import { reactive } from "vue";
import { articleStream, type GeneratedArticle } from "./articleDocument";
import { sanitizeArticleBlock } from "./articlePreview";
import { ai, type Model } from "./ai";
import { ERROR_CODES, getErrorMessage } from "./errors";
import type { ArticleChanges } from "./articleChatEdit";
import type { Reply } from "./ai";

type Generation = GeneratedArticle & {
  status: "idle" | "building" | "ready" | "failed";
  models: Model[];
  model: string;
  error: string;
  searchUnavailable: boolean;
};

const generations = new Map<string, Generation>();
const cacheKey = (id: string) => `bikkuri.article-generation:${id}`;

function updateArticle(id: string, generation: Generation, article: GeneratedArticle) {
  if (generation.status !== "ready" || generations.get(id) !== generation)
    throw new Error(ERROR_CODES.INVALID_ARTICLE_RESULT);
  localStorage.setItem(cacheKey(id), JSON.stringify({ ...generation, ...article }));
  Object.assign(generation, article);
}

export function editArticle(id: string, generation: Generation, { edits, css }: ArticleChanges) {
  const blocks = edits.length ? [...generation.blocks] : generation.blocks;
  for (const { index, html } of edits) {
    const block = sanitizeArticleBlock(html);
    if (!block || !blocks[index]) throw new Error(ERROR_CODES.INVALID_ARTICLE_RESULT);
    blocks[index] = block;
  }
  updateArticle(id, generation, {
    blocks,
    css: css ? `${generation.css}\n${css}` : generation.css,
    citations: generation.citations,
  });
}

export function regenerateArticle(id: string, generation: Generation, reply: Reply) {
  const article: GeneratedArticle = {
    css: "",
    blocks: [],
    citations: reply.citations ?? generation.citations,
  };
  try {
    const stream = articleStream((piece) => {
      if ("css" in piece) article.css = piece.css;
      else {
        const block = sanitizeArticleBlock(piece.html);
        if (!block) throw new Error();
        article.blocks.push(block);
      }
    });
    stream.push(reply.text);
    stream.finish();
    if (!article.blocks.length) throw new Error();
  } catch {
    throw new Error(ERROR_CODES.INVALID_ARTICLE_RESULT);
  }
  updateArticle(id, generation, article);
}

export function articleGeneration(id: string) {
  const existing = generations.get(id);
  if (existing) return existing;
  if (generations.size >= 12) {
    for (const [key, value] of generations) {
      if (value.status === "building") continue;
      generations.delete(key);
      break;
    }
  }
  const saved = localStorage.getItem(cacheKey(id));
  const restored = saved ? (JSON.parse(saved) as Generation) : undefined;
  const generation = reactive<Generation>(
    restored ?? {
      status: "idle",
      css: "",
      blocks: [],
      citations: [],
      models: [],
      model: "",
      error: "",
      searchUnavailable: false,
    },
  );
  generations.set(id, generation);
  return generation;
}

export async function generateArticle(
  id: string,
  generation: Generation,
  prompt: string,
  model: string,
  models: Model[],
  replace = false,
) {
  if (generation.status === "building" || (generation.status === "ready" && !replace)) return;
  const previous = generation.status === "ready" ? { ...generation } : undefined;
  generation.status = "building";
  generation.blocks = [];
  generation.css = "";
  generation.citations = [];
  generation.error = "";
  generation.searchUnavailable = false;
  let offset = 0;
  let invalid = false;
  let finished = false;
  const stream = articleStream((piece) => {
    if ("css" in piece) generation.css = piece.css;
    else {
      const block = sanitizeArticleBlock(piece.html);
      if (!block) throw new Error(ERROR_CODES.INVALID_ARTICLE_RESULT);
      generation.blocks.push(block);
    }
  });

  try {
    generation.models = models;
    generation.model = model;
    const reply = await ai.runPrompt(
      {
        model,
        article: true,
        webSearch: true,
        messages: [{ role: "user", content: prompt }],
      },
      (delta) => {
        if (finished || invalid) return;
        try {
          stream.push(delta);
          offset += delta.length;
        } catch {
          invalid = true;
        }
      },
    );
    finished = true;
    try {
      if (invalid) throw new Error();
      stream.push(reply.text.slice(offset));
      stream.finish();
      if (!generation.blocks.length) throw new Error();
    } catch {
      throw new Error(ERROR_CODES.INVALID_ARTICLE_RESULT);
    }
    generation.citations = reply.citations ?? [];
    generation.searchUnavailable = reply.searchUnavailable ?? false;
    if (generations.get(id) === generation) {
      localStorage.setItem(cacheKey(id), JSON.stringify({ ...generation, status: "ready" }));
    }
    generation.status = "ready";
  } catch (cause) {
    const error = getErrorMessage(cause, ERROR_CODES.REQUEST_FAILED);
    if (previous) {
      Object.assign(generation, previous);
      return error;
    }
    generation.error = error;
    generation.status = "failed";
  } finally {
    finished = true;
  }
}
