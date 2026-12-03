import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "Authentication required" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!supabaseUrl || !anonKey) return reply({ error: "Supabase environment is incomplete" }, 500);
    if (!openaiKey) return reply({ error: "AI_NOT_CONFIGURED: Add OPENAI_API_KEY to Supabase Edge Function secrets." }, 503);

    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !userData.user) return reply({ error: "Invalid session" }, 401);

    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("role").eq("id", userData.user.id).single();
    if (profileError || !["Admin", "Editor"].includes(profile?.role || "")) {
      return reply({ error: "Only Admin or Editor can use chapter analysis" }, 403);
    }

    const body = await req.json();
    const title = String(body?.title || "").slice(0, 300);
    const content = String(body?.content || "").slice(0, 80000);
    if (!content.trim()) return reply({ error: "Content is empty" }, 400);

    const prompt = [
      "Bạn là biên tập viên truyện dài. Phân tích cấu trúc chương của văn bản.",
      "Ưu tiên nhận diện tiêu đề theo dạng Chapter X: TIÊU ĐỀ, Chapter X — TIÊU ĐỀ, Chapter X - TIÊU ĐỀ.",
      "Không tự bịa chương hoặc số chương không xuất hiện. Phân biệt tiêu đề chương với câu văn thông thường.",
      "Trả về tiếng Việt, ngắn gọn, có cấu trúc: danh sách chương (số, tiêu đề, vị trí), chương thiếu số/thứ tự bất thường, tiêu đề trùng, gợi ý chuẩn hóa. Nếu không tìm thấy chương, nói rõ.",
      `Tiêu đề tổng: ${title || "(chưa có)"}`,
      "Nội dung:",
      content,
    ].join("\n\n");

    const aiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${openaiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        messages: [
          { role: "system", content: "Bạn phân tích cấu trúc chương chính xác, không bịa dữ liệu." },
          { role: "user", content: prompt },
        ],
      }),
    });
    const result = await aiResponse.json();
    if (!aiResponse.ok) {
      return reply({ error: result?.error?.message || "OpenAI request failed" }, aiResponse.status);
    }
    return reply({ analysis: result?.choices?.[0]?.message?.content || "Không có kết quả.", model: "gpt-4o-mini" });
  } catch (error) {
    console.error("chapter-analyzer error", error);
    return reply({ error: error instanceof Error ? error.message : "Unexpected server error" }, 500);
  }
});
