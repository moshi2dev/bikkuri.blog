use std::time::Duration;

use eventsource_stream::Eventsource;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::Value;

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

pub fn list_models() -> Result<Vec<Model>, String> {
    let credential = get_usable_credential()?;
    let response = client(Duration::from_secs(15))?
        .get(format!("{RESOURCE}/models"))
        .bearer_auth(credential.access_token)
        .send()
        .map_err(|_| ERROR_MODEL_LIST_FAILED.to_owned())?;
    if !response.status().is_success() {
        return Err(ERROR_MODEL_LIST_FAILED.to_owned());
    }
    let data: Value = response
        .json()
        .map_err(|_| ERROR_MODEL_LIST_FAILED.to_owned())?;
    let Some(models) = data.get("models").and_then(Value::as_array) else {
        return Err(ERROR_MODEL_LIST_FAILED.to_owned());
    };
    Ok(models
        .iter()
        .filter_map(|model| {
            let visibility = model.get("visibility")?.as_str()?;
            let slug = model.get("slug")?.as_str()?;
            let display_name = model.get("display_name")?.as_str()?;
            (visibility == "list").then(|| Model {
                slug: slug.to_owned(),
                display_name: display_name.to_owned(),
            })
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
    let input: Vec<_> = messages
        .iter()
        .map(|message| {
            serde_json::json!({
                "role": match message.role {
                    super::validation::Role::User => "user",
                    super::validation::Role::Assistant => "assistant",
                },
                "content": message.content,
            })
        })
        .collect();
    let mut payload = serde_json::json!({
        "model": model,
        "input": input,
        "store": false,
        "stream": true,
    });
    if web_search {
        payload["tools"] = serde_json::json!([{ "type": "web_search" }]);
    }
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())?;
    let response = client
        .post(format!("{RESOURCE}/responses"))
        .bearer_auth(credential.access_token)
        .json(&payload)
        .send()
        .await
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())?;
    if !response.status().is_success() {
        return Err(ERROR_REQUEST_FAILED.to_owned());
    }
    read_response_stream(response).await
}

fn client(timeout: Duration) -> Result<reqwest::blocking::Client, String> {
    reqwest::blocking::Client::builder()
        .timeout(timeout)
        .build()
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())
}

async fn read_response_stream(response: reqwest::Response) -> Result<ChatResponse, String> {
    let mut text = String::new();
    let mut citations = Vec::new();
    let mut completed = false;
    let mut events = response.bytes_stream().eventsource();
    while let Some(result) = events.next().await {
        let event = result.map_err(|_| ERROR_RESPONSE_FAILED.to_owned())?;
        process_event_data(&event.data, &mut text, &mut citations, &mut completed)?;
    }
    if !completed {
        return Err(ERROR_RESPONSE_FAILED.to_owned());
    }
    Ok(ChatResponse { text, citations })
}

fn process_event_data(
    data: &str,
    text: &mut String,
    citations: &mut Vec<Citation>,
    completed: &mut bool,
) -> Result<(), String> {
    let event: Value = match serde_json::from_str(data) {
        Ok(event) => event,
        Err(_) => return Ok(()),
    };
    match event.get("type").and_then(Value::as_str) {
        Some("response.output_text.delta") => {
            if let Some(delta) = event.get("delta").and_then(Value::as_str) {
                text.push_str(delta);
            }
        }
        Some("response.output_text.annotation.added") => {
            if let Some(citation) = parse_citation(&event) {
                citations.push(citation);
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

fn parse_citation(event: &Value) -> Option<Citation> {
    let annotation = event.get("annotation")?;
    if annotation.get("type")?.as_str()? != "url_citation" {
        return None;
    }
    let url = annotation.get("url")?.as_str()?;
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return None;
    }
    Some(Citation {
        start_index: annotation.get("start_index")?.as_u64()? as usize,
        end_index: annotation.get("end_index")?.as_u64()? as usize,
        url: url.to_owned(),
        title: annotation.get("title")?.as_str()?.to_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::{parse_citation, process_event_data, ChatResponse, Citation};
    use serde_json::json;

    #[test]
    fn accepts_http_url_citations() {
        let event = json!({
            "annotation": {
                "type": "url_citation",
                "start_index": 1,
                "end_index": 4,
                "url": "https://example.com",
                "title": "Example"
            }
        });
        assert_eq!(
            parse_citation(&event),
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
        let event = json!({
            "annotation": {
                "type": "url_citation",
                "start_index": 0,
                "end_index": 3,
                "url": "javascript:alert(1)",
                "title": "Unsafe"
            }
        });
        assert_eq!(parse_citation(&event), None);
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
    fn collects_text_from_response_delta_events() {
        let mut text = String::new();
        let mut citations = Vec::new();
        let mut completed = false;
        process_event_data(
            r#"{"type":"response.output_text.delta","delta":"Hello"}"#,
            &mut text,
            &mut citations,
            &mut completed,
        )
        .unwrap();
        process_event_data(
            r#"{"type":"response.completed"}"#,
            &mut text,
            &mut citations,
            &mut completed,
        )
        .unwrap();
        assert_eq!(text, "Hello");
        assert!(completed);
    }

    #[test]
    fn rejects_failed_response_events() {
        assert_eq!(
            process_event_data(
                r#"{"type":"response.failed"}"#,
                &mut String::new(),
                &mut Vec::new(),
                &mut false,
            )
            .unwrap_err(),
            "RESPONSE_FAILED"
        );
    }
}
