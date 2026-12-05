export const onRequestGet: PagesFunction = async ({ request }) => {
  const url = new URL(request.url);
  const isSecure = url.protocol === "https:";
  const cookie = [
    "cc_session=",
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    isSecure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");

  return new Response(null, {
    status: 302,
    headers: {
      Location: `${url.origin}/`,
      "Set-Cookie": cookie,
    },
  });
};
