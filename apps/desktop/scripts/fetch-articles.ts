const [id, extra] = process.argv.slice(process.argv[2] === "--" ? 3 : 2);
if (extra !== undefined || (id !== undefined && !/^[0-9a-f]{64}$/i.test(id))) {
  console.error("イベント ID は 64 桁の 16 進数で 1 件だけ指定してください。");
  process.exit(1);
}

const filter = id ? { ids: [id.toLowerCase()], kinds: [30023] } : { kinds: [30023], limit: 10 };
const socket = new WebSocket("ws://127.0.0.1:8080/");
let count = 0;
let finished = false;
const timeout = setTimeout(() => finish("記事の取得がタイムアウトしました。"), 10000);

function finish(error?: string) {
  if (finished) return;
  finished = true;
  clearTimeout(timeout);
  if (error) {
    console.error(error);
    process.exitCode = 1;
  }
  socket.close();
}

socket.onopen = () => socket.send(JSON.stringify(["REQ", "articles", filter]));
socket.onmessage = ({ data }) => {
  const [type, subscription, event] = JSON.parse(data);
  if (subscription !== "articles" || finished) return;
  if (type === "EVENT") {
    console.log(JSON.stringify(event, null, 2));
    count++;
  } else if (type === "EOSE") {
    if (!count) console.log("該当する記事はありません。");
    finish();
  } else if (type === "CLOSED") {
    finish("リレーが購読を終了しました。");
  }
};
socket.onerror = () => finish("ローカルリレーに接続できません。");
socket.onclose = () => finish("記事の取得中に接続が切れました。");
