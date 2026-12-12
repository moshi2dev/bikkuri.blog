use std::time::Duration;

use async_openai::{
    config::OpenAIConfig,
    types::responses::{
        Annotation, CreateResponse, EasyInputContent, EasyInputMessage, InputItem, InputParam,
        ResponseStreamEvent, Role as ApiRole, Tool, WebSearchTool,
    },
    Client,
};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use url::Url;

use super::{
    credentials::get_usable_credential, validation::ChatMessage, ERROR_MODEL_LIST_FAILED,
    ERROR_REQUEST_FAILED, ERROR_RESPONSE_FAILED,
};

const RESOURCE: &str = "https://api.openai.com/v1";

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
) -> Result<ChatResponse, String> {
    let credential = tauri::async_runtime::spawn_blocking(get_usable_credential)
        .await
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())??;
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
    let request = CreateResponse {
        model: Some(model),
        input: InputParam::Items(input),
        store: Some(false),
        stream: Some(true),
        tools: web_search.then(|| vec![Tool::WebSearch(WebSearchTool::default())]),
        ..Default::default()
    };
    let client = client(credential.access_token, Duration::from_secs(120))?;
    let events = client
        .responses()
        .create_stream(request)
        .await
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())?;
    read_response_stream(events).await
}

fn client(access_token: String, timeout: Duration) -> Result<Client<OpenAIConfig>, String> {
    let http_client = reqwest_13::Client::builder()
        .timeout(timeout)
        .build()
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())?;
    let config = OpenAIConfig::new()
        .with_api_key(access_token)
        .with_api_base(RESOURCE);
    Ok(Client::with_config(config).with_http_client(http_client))
}

async fn read_response_stream(
    mut events: async_openai::types::responses::ResponseStream,
) -> Result<ChatResponse, String> {
    let mut text = String::new();
    let mut citations = Vec::new();
    let mut completed = false;
    while let Some(result) = events.next().await {
        let event = result.map_err(|_| ERROR_RESPONSE_FAILED.to_owned())?;
        process_event(&event, &mut text, &mut citations, &mut completed)?;
    }
    if !completed {
        return Err(ERROR_RESPONSE_FAILED.to_owned());
    }
    Ok(ChatResponse { text, citations })
}

fn process_event(
    event: &ResponseStreamEvent,
    text: &mut String,
    citations: &mut Vec<Citation>,
    completed: &mut bool,
) -> Result<(), String> {
    match event {
        ResponseStreamEvent::ResponseOutputTextDelta(event) => text.push_str(&event.delta),
        ResponseStreamEvent::ResponseOutputTextAnnotationAdded(event) => {
            if let Some(annotation) = &event.annotation {
                if let Some(citation) = parse_citation(annotation) {
                    citations.push(citation);
                }
            }
        }
        ResponseStreamEvent::ResponseCompleted(_) => *completed = true,
        ResponseStreamEvent::ResponseFailed(_)
        | ResponseStreamEvent::ResponseIncomplete(_)
        | ResponseStreamEvent::ResponseError(_) => {
            return Err(ERROR_RESPONSE_FAILED.to_owned());
        }
        _ => {}
    }
    Ok(())
}

fn parse_citation(annotation: &Annotation) -> Option<Citation> {
    if !matches!(annotation, Annotation::UrlCitation(_)) {
        return None;
    }
    let citation: UrlCitation =
        serde_json::from_value(serde_json::to_value(annotation).ok()?).ok()?;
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
    use super::{parse_citation, process_event, ChatResponse, Citation};
    use async_openai::types::responses::{Annotation, ResponseStreamEvent};
    use serde_json::json;

    #[test]
    fn accepts_http_url_citations() {
        let annotation: Annotation = serde_json::from_value(json!({
            "type": "url_citation",
            "start_index": 1,
            "end_index": 4,
            "url": "https://example.com",
            "title": "Example"
        }))
        .unwrap();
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
        let annotation: Annotation = serde_json::from_value(json!({
            "type": "url_citation",
            "start_index": 0,
            "end_index": 3,
            "url": "javascript:alert(1)",
            "title": "Unsafe"
        }))
        .unwrap();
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
    fn collects_text_from_typed_response_events() {
        let event: ResponseStreamEvent = serde_json::from_value(json!({
            "type": "response.output_text.delta",
            "sequence_number": 0,
            "item_id": "item_1",
            "output_index": 0,
            "content_index": 0,
            "delta": "Hello"
        }))
        .unwrap();
        let mut text = String::new();
        process_event(&event, &mut text, &mut Vec::new(), &mut false).unwrap();
        assert_eq!(text, "Hello");
    }

    #[test]
    fn rejects_error_response_events() {
        let event: ResponseStreamEvent = serde_json::from_value(json!({
            "type": "error",
            "sequence_number": 0,
            "message": "failed"
        }))
        .unwrap();
        assert_eq!(
            process_event(&event, &mut String::new(), &mut Vec::new(), &mut false).unwrap_err(),
            "RESPONSE_FAILED"
        );
    }
}
