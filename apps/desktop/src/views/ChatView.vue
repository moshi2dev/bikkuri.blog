<script setup lang="ts">
import ActionBar from "../components/ActionBar.vue";
import { borderless } from "../styles/primevue";
import { computed, ref, watch } from "vue";
import ArticleSection from "../components/ArticleSection.vue";
import { ArrowUp, Globe, Trash2 } from "@lucide/vue";
import Card from "primevue/card";
import Textarea from "primevue/textarea";
import IconButton from "../components/IconButton.vue";
import AppLayout from "../components/AppLayout.vue";
import AccountMenu from "../components/AccountMenu.vue";
import ModelPicker from "../components/ModelPicker.vue";
import { chatgpt, type Model } from "../lib/chatgpt";
import { signingOut } from "../lib/signIn";
import ChatMessage from "../components/ChatMessage.vue";
import { recentConversation, type Message } from "../lib/conversation";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { session, sessionError } from "../lib/session";

const models = ref<Model[]>([]);
const selectedModel = ref("");
const messageInput = ref("");
const messages = ref<Message[]>([]);
const webSearch = ref(true);
const errorMessage = ref("");
const loadingModels = ref(false);
const running = ref(false);
const busy = computed(() => running.value || signingOut.value);
const disabled = computed(() => busy.value || !session.value.canRunPrompts);

async function refreshModels() {
  loadingModels.value = true;
  errorMessage.value = "";
  try {
    const availableModels = await chatgpt.listModels();
    models.value = availableModels;
    if (!availableModels.some((model) => model.slug === selectedModel.value)) {
      selectedModel.value = availableModels[0]?.slug ?? "";
    }
  } catch (error) {
    errorMessage.value = getErrorMessage(error, ERROR_CODES.MODEL_LIST_FAILED);
  } finally {
    loadingModels.value = false;
  }
}

async function sendMessage() {
  const content = messageInput.value.trim();
  if (!content || !selectedModel.value || disabled.value) return;
  running.value = true;
  errorMessage.value = "";
  try {
    const user: Message = { role: "user", content };
    const reply = ref<Message>({ role: "assistant", content: "" });
    const stream = chatgpt.runPrompt({
      model: selectedModel.value,
      webSearch: webSearch.value,
      messages: recentConversation(messages.value, user),
    });
    for await (const chunk of stream) {
      if (!reply.value.content) {
        messages.value.push(user, reply.value);
        messageInput.value = "";
      }
      reply.value.content += chunk.text;
      if (chunk.citations) reply.value.citations = chunk.citations;
    }
  } catch (error) {
    errorMessage.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  } finally {
    running.value = false;
  }
}

function clearConversation() {
  messages.value = [];
  errorMessage.value = "";
}

watch(
  () => session.value.canRunPrompts,
  (allowed) => {
    if (allowed) void refreshModels();
  },
  { immediate: true },
);
</script>

<template>
  <AppLayout title="チャット">
    <template #actions><AccountMenu :running="running" /></template>
    <ArticleSection />
    <p v-if="!session.canRunPrompts">プラン利用を許可して再接続してください。</p>
    <Card>
      <template #content>
        <form @submit.prevent="sendMessage">
          <Textarea
            class="message"
            :dt="{ root: { ...borderless, background: 'transparent' } }"
            fluid
            auto-resize
            v-model="messageInput"
            rows="2"
            aria-label="メッセージ"
            placeholder="メッセージを入力"
            maxlength="12000"
            required
            :disabled="disabled"
          />
          <ActionBar aria-label="メッセージ操作"
            ><template #end>
              <IconButton
                :icon="Trash2"
                v-if="messages.length"
                label="会話をクリア"
                :disabled="busy"
                @click="clearConversation"
              />
              <IconButton
                :icon="Globe"
                label="Web 検索を使う"
                :aria-pressed="webSearch"
                :disabled="busy"
                @click="webSearch = !webSearch"
              />
              <ModelPicker
                v-model="selectedModel"
                :models="models"
                :loading="loadingModels"
                :disabled="disabled"
                @refresh="refreshModels"
              />
              <span v-if="running" role="status">返答を待っています…</span>
              <IconButton
                :icon="ArrowUp"
                type="submit"
                primary
                label="送信"
                :disabled="disabled || !selectedModel || !messageInput.trim()"
              /> </template
          ></ActionBar>
        </form>
      </template>
    </Card>
    <p v-if="errorMessage || sessionError" role="alert">{{ errorMessage || sessionError }}</p>
    <ol aria-label="会話" aria-live="polite" :aria-busy="running">
      <ChatMessage v-for="(message, index) in messages" :key="index" :message="message" />
    </ol>
  </AppLayout>
</template>

<style scoped>
.message {
  display: block;
  min-height: 4.35rem;
  max-height: 16rem;
}
ol {
  list-style: none;
  padding: 0;
}
</style>
