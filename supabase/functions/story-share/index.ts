import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SITE = "https://storyorange.github.io/Web/";
const PROJECT_URL = "https://sxgztvdgxjaimkxyratf.supabase.co";
// Publishable key only: this endpoint reads rows already public to website visitors.
const PUBLISHABLE_KEY = "sb_publishable_nAj68No8jkxeskr53KvmEA_PuSuArjx";

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c] as string));

const safeImage = (v: unknown) => {
  try {
    const u = new URL(String(v || ""));
    return u.protocol === "https:" ? u.href : "";
  } catch {
    return "";
  }
};

Deno.serve(async (req: Request) => {
  const requestUrl = new URL(req.url);
  const slug = (requestUrl.searchParams.get("slug") || "").trim();
  if (!slug || slug.length > 220) {
    return new Response("Missing or invalid story slug", { status: 400 });
  }

  try {
    const api = new URL("/rest/v1/posts", PROJECT_URL);
    api.searchParams.set("select", "title,slug,seo_title,seo_description,intro_content,image_url");
    api.searchParams.set("slug", "eq." + slug);
    api.searchParams.set("status", "eq.published");
    api.searchParams.set("limit", "1");

    const response = await fetch(api, {
      headers: {
        apikey: PUBLISHABLE_KEY,
        Authorization: "Bearer " + PUBLISHABLE_KEY,
        Accept: "application/json",
      },
    });
    if (!response.ok) {
      console.error("Post lookup failed:", response.status, await response.text());
      return new Response("Unable to load story metadata", { status: 502 });
    }

    const post = (await response.json())?.[0];
    if (!post) return new Response("Story not found", { status: 404 });

    const title = String(post.seo_title || post.title || "StoryOrange")
      .replace(/\s+/g, " ").trim().slice(0, 180);
    const description = String(
      post.seo_description || post.intro_content || "Read this story on StoryOrange.",
    ).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 220);
    const image = safeImage(post.image_url);
    const canonical = requestUrl.href;
    const destination = SITE + "story.html?slug=" + encodeURIComponent(post.slug);

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — StoryOrange</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="StoryOrange">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
${image ? `<meta property="og:image" content="${esc(image)}">
<meta property="og:image:secure_url" content="${esc(image)}">
<meta property="og:image:alt" content="${esc(title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">` : '<meta name="twitter:card" content="summary">'}
</head>
<body>
<p>Opening <a href="${esc(destination)}">${esc(title)}</a>…</p>
<script>location.replace(${JSON.stringify(destination)});</script>
</body>
</html>`;

    return new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=0, s-maxage=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("story-share:", error);
    return new Response("Unable to prepare story share preview", { status: 500 });
  }
});
