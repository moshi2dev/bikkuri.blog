const reply = `初めての夜景撮影なら、日が沈む少し前に着くのがおすすめです。空に青みが残っていると、建物の輪郭まできれいに写ります。

## スマホで撮るときのコツ

- 手すりに肘をついて、カメラの揺れを抑えます。
- 街灯の近くをタップして、明るさを少し下げます。
- 川沿いでは、水面に映る光も画面に入れてみてください。

同じ場所から日没直後とその15分後に撮ってみると、空と街の明るさの変化を比べられます。`;

export async function* devReply() {
  for (let i = 0; i < reply.length; i += 4) {
    await new Promise((resolve) => setTimeout(resolve, i === 0 ? 500 : 80));
    yield reply.slice(i, i + 4);
  }
}
