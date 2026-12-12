import gleam/bytes_tree
import gleam/erlang/process
import gleam/http/request.{type Request}
import gleam/http/response.{type Response}
import gleam/option.{None}
import mist.{type Connection, type ResponseData}

pub fn main() {
  let assert Ok(_) =
    mist.new(handle_request)
    |> mist.bind("127.0.0.1")
    |> mist.port(8080)
    |> mist.start

  process.sleep_forever()
}

fn handle_request(request: Request(Connection)) -> Response(ResponseData) {
  case request.path {
    "/" ->
      mist.websocket(
        request:,
        handler: fn(state, message, _connection) {
          case message {
            mist.Closed | mist.Shutdown -> mist.stop()
            _ -> mist.continue(state)
          }
        },
        on_init: fn(_connection) { #(Nil, None) },
        on_close: fn(_state) { Nil },
      )
    _ -> response.new(404) |> response.set_body(mist.Bytes(bytes_tree.new()))
  }
}
