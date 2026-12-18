use std::time::Duration;

use async_openai::{
    config::OpenAIConfig,
    types::responses::{
        CreateResponse, EasyInputContent, EasyInputMessage, InputItem, InputParam, Role as ApiRole,
        Tool, WebSearchTool,
    },
    types::stream::StreamResponse,
    Client,
};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use url::Url;

use super::{
    credentials::get_usable_credential, validation::ChatMessage, ERROR_MODEL_LIST_FAILED,
    ERROR_REQUEST_FAILED, ERROR_RESPONSE_FAILED,
};

const RESOURCE: &str = "https://api.openai.com/v1";
const ARTICLE_INSTRUCTIONS: &str = r#"あなたはブログの編集者とデザイナーです。読者にそのまま公開できる、読み応えのある記事を制作してください。
指定がなければ、日本語の記事では本文を1,800〜2,800字程度にし、導入・5〜7の章・結びを用意してください。他の言語も同程度の情報量にしてください。
各章に具体例、背景、手順、理由などを盛り込み、同じ説明の繰り返しで長くしないでください。字数や構成の指定があればそちらを優先します。
冒頭の図版と、本文を補う図版を少なくとも1点ずつ、実際に表示される figure として組み込んでください。
画像は提供された、または調査で確認した直接の HTTPS 画像URLだけを img に使い、具体的な alt と必要に応じて figcaption を付けてください。
適切な画像URLが確認できなければ、インラインSVGの図解やイラストを作ってください。画像URLや出典を推測で作らず、空の図版や画像の説明文だけで済ませないでください。
出典と本文中のリンクは、意味の分かるラベルを付けた HTML の a 要素で書いてください。Markdownのリンク記法は使わず、確認できた HTTP/HTTPS URLだけにリンクしてください。
配色・余白・タイポグラフィを題材に合わせ、スマートフォンでは本文と図版を読みやすい1列にしてください。
出力は1行につき1つのJSONオブジェクトとするNDJSONです。最初の行は{"css":"..."}で記事全体のCSSを指定してください。
続く各行は{"html":"..."}とし、完成した見出しや章のHTMLを1つずつ出力してください。各HTMLはheader、section、figure、aside、footerのいずれか一つをルートとし、開始タグと終了タグを同じ行に含めます。見出し、章、結びの順番で出力してください。article要素で包む必要はありません。
コードフェンス、外側の配列、説明、JavaScript、フォーム、外部フォント、CSSの外部URLは使いません。出力全体を48,000文字未満に収めてください。"#;
const QUESTION_INSTRUCTIONS: &str =
    "渡された記事に関する質問に答えてください。記事に書かれていないことは区別してください。記事の再生成はせず、質問には読みやすい通常のテキストで答えてください。";

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Model {
    pub slug: String,
    pub display_name: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Citation {
    pub start_index: usize,
    pub end_index: usize,
    pub url: String,
    pub title: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct ChatResponse {
    pub text: String,
    pub citations: Vec<Citation>,
}

#[derive(Deserialize)]
struct ChatGptModelList {
    models: Vec<ChatGptModel>,
}

#[derive(Deserialize)]
struct ChatGptModel {
    slug: String,
    display_name: String,
    visibility: String,
}

#[derive(Deserialize)]
struct UrlCitation {
    start_index: usize,
    end_index: usize,
    url: String,
    title: String,
}

pub async fn list_models() -> Result<Vec<Model>, String> {
    let credential = tauri::async_runtime::spawn_blocking(get_usable_credential)
        .await
        .map_err(|_| ERROR_MODEL_LIST_FAILED.to_owned())?
        .map_err(|_| ERROR_MODEL_LIST_FAILED.to_owned())?;
    let client = client(credential.access_token, Duration::from_secs(15))?;
    let model_list: ChatGptModelList = client
        .models()
        .list_byot()
        .await
        .map_err(|_| ERROR_MODEL_LIST_FAILED.to_owned())?;

    Ok(model_list
        .models
        .into_iter()
        .filter(|model| model.visibility == "list")
        .map(|model| Model {
            slug: model.slug,
            display_name: model.display_name,
        })
        .collect())
}

pub async fn run_prompt(
    model: String,
    messages: Vec<ChatMessage>,
    web_search: bool,
    article: bool,
    on_delta: tauri::ipc::Channel<String>,
) -> Result<ChatResponse, String> {
    let credential = tauri::async_runtime::spawn_blocking(get_usable_credential)
        .await
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())??;
    let request = create_response_request(model, messages, web_search, article);
    let client = client(credential.access_token, Duration::from_secs(120))?;
    let events = client
        .responses()
        // ChatGPT can send event types newer than the SDK's generated enum.
        // Keep the SDK's HTTP/SSE transport, but decode events as JSON values
        // so an unfamiliar event does not discard the entire response.
        .create_stream_byot(request)
        .await
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())?;
    read_response_stream(events, |delta| {
        on_delta
            .send(delta.to_owned())
            .map_err(|_| ERROR_RESPONSE_FAILED.to_owned())
    })
    .await
}

fn create_response_request(
    model: String,
    messages: Vec<ChatMessage>,
    web_search: bool,
    article: bool,
) -> CreateResponse {
    let input = messages
        .into_iter()
        .map(|message| {
            InputItem::EasyMessage(EasyInputMessage {
                role: match message.role {
                    super::validation::Role::User => ApiRole::User,
                    super::validation::Role::Assistant => ApiRole::Assistant,
                },
                content: EasyInputContent::Text(message.content),
                ..Default::default()
            })
        })
        .collect();

    CreateResponse {
        model: Some(model),
        input: InputParam::Items(input),
        instructions: Some(
            if article {
                ARTICLE_INSTRUCTIONS
            } else {
                QUESTION_INSTRUCTIONS
            }
            .to_owned(),
        ),
        store: Some(false),
        stream: Some(true),
        tools: web_search.then(|| vec![Tool::WebSearch(WebSearchTool::default())]),
        ..Default::default()
    }
}

fn client(access_token: String, timeout: Duration) -> Result<Client<OpenAIConfig>, String> {
    client_with_api_base(access_token, timeout, RESOURCE)
}

fn client_with_api_base(
    access_token: String,
    timeout: Duration,
    api_base: &str,
) -> Result<Client<OpenAIConfig>, String> {
    let http_client = reqwest_13::Client::builder()
        .timeout(timeout)
        .build()
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())?;
    let config = OpenAIConfig::new()
        .with_api_key(access_token)
        .with_api_base(api_base);
    Ok(Client::with_config(config).with_http_client(http_client))
}

async fn read_response_stream(
    mut events: StreamResponse<Value>,
    mut on_delta: impl FnMut(&str) -> Result<(), String>,
) -> Result<ChatResponse, String> {
    let mut text = String::new();
    let mut citations = Vec::new();
    let mut completed = false;
    while let Some(result) = events.next().await {
        let event = result.map_err(|_| ERROR_RESPONSE_FAILED.to_owned())?;
        let before = text.len();
        process_event(&event, &mut text, &mut citations, &mut completed)?;
        if text.len() > before {
            on_delta(&text[before..])?;
        }
    }
    if !completed {
        return Err(ERROR_RESPONSE_FAILED.to_owned());
    }
    Ok(ChatResponse { text, citations })
}

fn process_event(
    event: &Value,
    text: &mut String,
    citations: &mut Vec<Citation>,
    completed: &mut bool,
) -> Result<(), String> {
    match event.get("type").and_then(Value::as_str) {
        Some("response.output_text.delta") => {
            if let Some(delta) = event.get("delta").and_then(Value::as_str) {
                text.push_str(delta);
            }
        }
        Some("response.output_text.annotation.added") => {
            if let Some(annotation) = event.get("annotation") {
                if let Some(citation) = parse_citation(annotation) {
                    citations.push(citation);
                }
            }
        }
        Some("response.completed") => *completed = true,
        Some("response.failed" | "response.incomplete" | "error") => {
            return Err(ERROR_RESPONSE_FAILED.to_owned());
        }
        _ => {}
    }
    Ok(())
}

fn parse_citation(annotation: &Value) -> Option<Citation> {
    if annotation.get("type")?.as_str()? != "url_citation" {
        return None;
    }
    let citation: UrlCitation = serde_json::from_value(annotation.clone()).ok()?;
    let url = Url::parse(&citation.url).ok()?;
    if !matches!(url.scheme(), "http" | "https") {
        return None;
    }
    Some(Citation {
        start_index: citation.start_index,
        end_index: citation.end_index,
        url: citation.url,
        title: citation.title,
    })
}

#[cfg(test)]
mod tests {
    use super::{
        client_with_api_base, create_response_request, parse_citation, process_event,
        read_response_stream, ChatResponse, Citation,
    };
    use crate::chatgpt::validation::{ChatMessage, Role};
    use serde_json::json;
    use std::{net::TcpListener, sync::mpsc, thread, time::Duration};
    use tiny_http::{Header, Response, Server};

    #[test]
    fn accepts_http_url_citations() {
        let annotation = json!({
            "type": "url_citation",
            "start_index": 1,
            "end_index": 4,
            "url": "https://example.com",
            "title": "Example"
        });
        assert_eq!(
            parse_citation(&annotation),
            Some(Citation {
                start_index: 1,
                end_index: 4,
                url: "https://example.com".to_owned(),
                title: "Example".to_owned(),
            })
        );
    }

    #[test]
    fn rejects_non_http_citations() {
        let annotation = json!({
            "type": "url_citation",
            "start_index": 0,
            "end_index": 3,
            "url": "javascript:alert(1)",
            "title": "Unsafe"
        });
        assert_eq!(parse_citation(&annotation), None);
    }

    #[test]
    fn response_is_serializable_for_the_frontend() {
        let value = serde_json::to_value(ChatResponse {
            text: "answer".to_owned(),
            citations: vec![Citation {
                start_index: 0,
                end_index: 6,
                url: "https://example.com".to_owned(),
                title: "Example".to_owned(),
            }],
        })
        .unwrap();
        assert_eq!(value["citations"][0]["startIndex"], 0);
        assert_eq!(value["citations"][0]["endIndex"], 6);
    }

    #[test]
    fn collects_text_from_response_events_and_ignores_unknown_types() {
        let mut text = String::new();
        let mut citations = Vec::new();
        let mut completed = false;
        process_event(
            &json!({
            "type": "response.output_text.delta",
            "delta": "Hello"
            }),
            &mut text,
            &mut citations,
            &mut completed,
        )
        .unwrap();
        process_event(
            &json!({"type": "response.new_chatgpt_event", "payload": {"value": 1}}),
            &mut text,
            &mut citations,
            &mut completed,
        )
        .unwrap();
        process_event(
            &json!({"type": "response.completed"}),
            &mut text,
            &mut citations,
            &mut completed,
        )
        .unwrap();
        assert_eq!(text, "Hello");
        assert!(completed);
    }

    #[test]
    fn rejects_failed_and_incomplete_response_events() {
        for event in [
            json!({"type": "response.failed"}),
            json!({"type": "response.incomplete"}),
            json!({"type": "error"}),
        ] {
            assert_eq!(
                process_event(&event, &mut String::new(), &mut Vec::new(), &mut false).unwrap_err(),
                "RESPONSE_FAILED"
            );
        }
    }

    #[test]
    fn serializes_the_expected_responses_api_request() {
        let request = create_response_request(
            "gpt-test".to_owned(),
            vec![ChatMessage {
                role: Role::User,
                content: "hello".to_owned(),
            }],
            true,
            true,
        );
        let request = serde_json::to_value(request).unwrap();

        assert_eq!(request["model"], "gpt-test");
        assert_eq!(request["store"], false);
        assert_eq!(request["stream"], true);
        assert_eq!(request["input"][0]["role"], "user");
        assert_eq!(request["input"][0]["content"], "hello");
        assert_eq!(request["instructions"], super::ARTICLE_INSTRUCTIONS);
        assert_eq!(request["tools"][0]["type"], "web_search");
    }

    #[test]
    fn omits_web_search_tool_when_disabled() {
        let request = create_response_request(
            "gpt-test".to_owned(),
            vec![ChatMessage {
                role: Role::Assistant,
                content: "previous answer".to_owned(),
            }],
            false,
            false,
        );
        let request = serde_json::to_value(request).unwrap();

        assert_eq!(request["input"][0]["role"], "assistant");
        assert_eq!(request["instructions"], super::QUESTION_INSTRUCTIONS);
        assert!(request.get("tools").is_none());
    }

    #[test]
    fn sdk_sends_expected_request_and_accepts_unknown_sse_events() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let server = Server::from_listener(listener, None).unwrap();
        let (request_sender, request_receiver) = mpsc::channel();
        let worker = thread::spawn(move || {
            let mut request = server.recv().unwrap();
            let method = request.method().to_string();
            let path = request.url().to_owned();
            let authorization = request
                .headers()
                .iter()
                .find(|header| header.field.equiv("Authorization"))
                .map(|header| header.value.to_string());
            let mut body = String::new();
            request.as_reader().read_to_string(&mut body).unwrap();
            request
                .respond(
                    Response::from_string(concat!(
                        "event: response.experimental_event\n",
                        "data: {\"type\":\"response.experimental_event\",\"value\":1}\n\n",
                        "event: response.output_text.delta\n",
                        "data: {\"type\":\"response.output_text.delta\",\"delta\":\"Hello\"}\n\n",
                        "event: response.completed\n",
                        "data: {\"type\":\"response.completed\"}\n\n",
                        "data: [DONE]\n\n"
                    ))
                    .with_header(Header::from_bytes("Content-Type", "text/event-stream").unwrap()),
                )
                .unwrap();
            request_sender
                .send((method, path, authorization, body))
                .unwrap();
        });

        let request = create_response_request(
            "gpt-test".to_owned(),
            vec![ChatMessage {
                role: Role::User,
                content: "hello".to_owned(),
            }],
            false,
            true,
        );
        let client = client_with_api_base(
            "test-token".to_owned(),
            Duration::from_secs(5),
            &format!("http://{address}/v1"),
        )
        .unwrap();
        let events =
            tauri::async_runtime::block_on(client.responses().create_stream_byot(request)).unwrap();
        let mut deltas = Vec::new();
        let response = tauri::async_runtime::block_on(read_response_stream(events, |delta| {
            deltas.push(delta.to_owned());
            Ok(())
        }))
        .unwrap();
        assert_eq!(deltas, ["Hello"]);
        let (method, path, authorization, body) = request_receiver
            .recv_timeout(Duration::from_secs(5))
            .unwrap();
        worker.join().unwrap();

        assert_eq!(response.text, "Hello");
        assert_eq!(method, "POST");
        assert_eq!(path, "/v1/responses");
        assert_eq!(authorization.as_deref(), Some("Bearer test-token"));
        let body: serde_json::Value = serde_json::from_str(&body).unwrap();
        assert_eq!(body["model"], "gpt-test");
        assert_eq!(body["input"][0]["role"], "user");
        assert_eq!(body["input"][0]["content"], "hello");
        assert_eq!(body["store"], false);
        assert_eq!(body["stream"], true);
    }
}
