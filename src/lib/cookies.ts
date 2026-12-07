// リクエストの Cookie から、名前の合うものの値を取り出す。なければ undefined
export function readCookie(request: Request, name: string): string | undefined {
  const pairs = (request.headers.get("cookie") ?? "").split(";").map((pair) => pair.trim());
  return pairs.find((pair) => pair.startsWith(`${name}=`))?.slice(name.length + 1);
}

// Set-Cookie に入れる文字を作る。maxAge は期限の秒数（0 にすると、ブラウザが Cookie を消す）
// HttpOnly：画面のプログラムから読めない。SameSite=Lax：ほかのサイトからの送信に付けない
// Secure：暗号化した通信だけで送る。手元の http://localhost でも動くように、本番だけ付ける
export function buildCookie(name: string, value: string, maxAge: number): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
}
