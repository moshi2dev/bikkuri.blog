use serde::{Deserialize, Serialize};

use super::{
    ERROR_CONVERSATION_TOO_LONG, ERROR_INVALID_MESSAGE, ERROR_MESSAGE_COUNT_INVALID,
    ERROR_REQUEST_FAILED,
};

pub fn validate_model(model: &str) -> Result<(), String> {
    if model.trim().is_empty()
        || model.encode_utf16().count() > 200
        || model.chars().any(char::is_control)
    {
        return Err(ERROR_REQUEST_FAILED.to_owned());
    }
    Ok(())
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    User,
    Assistant,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct ChatMessage {
    pub role: Role,
    pub content: String,
}

pub fn validate_messages(messages: Vec<ChatMessage>) -> Result<Vec<ChatMessage>, String> {
    if messages.is_empty() || messages.len() > 40 {
        return Err(ERROR_MESSAGE_COUNT_INVALID.to_owned());
    }

    let mut total_length = 0;
    for message in &messages {
        let length = message.content.encode_utf16().count();
        let max_length = match message.role {
            Role::User => 12_000,
            Role::Assistant => 48_000,
        };
        if message.content.trim().is_empty() || length > max_length {
            return Err(ERROR_INVALID_MESSAGE.to_owned());
        }
        total_length += length;
    }
    if total_length > 48_000 {
        return Err(ERROR_CONVERSATION_TOO_LONG.to_owned());
    }
    if !matches!(
        messages.last().map(|message| &message.role),
        Some(Role::User)
    ) {
        return Err(ERROR_INVALID_MESSAGE.to_owned());
    }
    Ok(messages)
}

#[cfg(test)]
mod tests {
    use super::{validate_messages, ChatMessage, Role};

    fn user_message(content: &str) -> ChatMessage {
        ChatMessage {
            role: Role::User,
            content: content.to_owned(),
        }
    }

    #[test]
    fn rejects_empty_or_oversized_message_lists() {
        assert_eq!(
            validate_messages(Vec::new()).unwrap_err(),
            "MESSAGE_COUNT_INVALID"
        );
        let messages = (0..41).map(|_| user_message("hello")).collect();
        assert_eq!(
            validate_messages(messages).unwrap_err(),
            "MESSAGE_COUNT_INVALID"
        );
    }

    #[test]
    fn requires_a_nonempty_user_message_at_the_end() {
        assert_eq!(
            validate_messages(vec![user_message("  ")]).unwrap_err(),
            "INVALID_MESSAGE"
        );
        let messages = vec![
            user_message("hello"),
            ChatMessage {
                role: Role::Assistant,
                content: "answer".to_owned(),
            },
        ];
        assert_eq!(validate_messages(messages).unwrap_err(), "INVALID_MESSAGE");
    }

    #[test]
    fn enforces_message_and_conversation_limits() {
        assert_eq!(
            validate_messages(vec![user_message(&"a".repeat(12_001))]).unwrap_err(),
            "INVALID_MESSAGE"
        );
        let messages = vec![
            ChatMessage {
                role: Role::Assistant,
                content: "a".repeat(48_000),
            },
            user_message("b"),
        ];
        assert_eq!(
            validate_messages(messages).unwrap_err(),
            "CONVERSATION_TOO_LONG"
        );
    }

    #[test]
    fn accepts_a_valid_user_message() {
        let messages = vec![user_message("hello")];
        assert!(validate_messages(messages).is_ok());
    }
}
