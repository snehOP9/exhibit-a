export async function GET(
  r: Request,
  ctx: { params: Promise<{ slug: string }> },
) {
  return Response.redirect(
    new URL(
      "/api/v1/public/cases/" +
        encodeURIComponent((await ctx.params).slug) +
        "/card.png",
      r.url,
    ),
    302,
  );
}
