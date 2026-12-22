const express = require("express");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const projects = new Map();

app.use(express.json({ limit: "35mb" }));
app.use(express.static(path.join(__dirname, "public")));

const agents = [
  "Trend Radar", "Clone Builder", "Trend Hunter", "Script AI",
  "Visual AI", "Voice AI", "Editor AI", "Publisher AI", "Growth AI"
];

app.get("/healthz", (_req, res) => res.json({ status: "ok", app: "AI VIDEO EMPIRE" }));

app.get("/api/status", (_req, res) => {
  res.json({
    project: "AI VIDEO EMPIRE",
    mode: "content-studio",
    publishing: "manual approval required",
    aiConfigured: Boolean(process.env.OPENAI_API_KEY),
    klingConfigured: Boolean(process.env.KLING_API_KEY),
    agents: agents.map(name => ({ name, status: "ready" })),
    projects: projects.size
  });
});

app.get("/api/projects", (_req, res) => {
  res.json([...projects.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
});

app.post("/api/projects", async (req, res) => {
  const topic = String(req.body.topic || "").trim().slice(0, 300);
  const platform = String(req.body.platform || "YouTube Shorts").slice(0, 40);
  const language = String(req.body.language || "Finnish").slice(0, 40);
  const tone = String(req.body.tone || "Energetic and entertaining").slice(0, 100);
  if (topic.length < 3) return res.status(400).json({ error: "Anna videolle aihe (vähintään 3 merkkiä)." });

  const project = {
    id: crypto.randomUUID(),
    topic, platform, language, tone,
    status: "draft",
    approval: "not_requested",
    createdAt: new Date().toISOString(),
    script: null,
    note: null
  };

  if (process.env.OPENAI_API_KEY) {
    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + process.env.OPENAI_API_KEY,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4o-mini",
          temperature: 0.8,
          messages: [
            { role: "system", content: "You are Script AI for an original video studio. Create original, useful scripts. Do not imitate a specific creator or reproduce copyrighted scripts. Return a clear title, hook, narration, shot ideas and ending CTA. Keep it suitable for the requested platform and language." },
            { role: "user", content: "Create an original video script. Topic: " + topic + ". Platform: " + platform + ". Language: " + language + ". Tone: " + tone + ". Include title, hook, narration, shot-by-shot visual ideas and CTA." }
          ]
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "AI script request failed");
      project.script = data.choices?.[0]?.message?.content || "";
      project.status = "script_ready";
      project.note = "AI created a first script draft. Human review is required.";
    } catch (error) {
      project.status = "needs_setup";
      project.note = "AI script generation failed: " + error.message;
    }
  } else {
    project.status = "needs_setup";
    project.note = "Add OPENAI_API_KEY in Render environment variables to enable real AI script generation. No AI content has been fabricated.";
  }

  projects.set(project.id, project);
  res.status(201).json(project);
});

app.post("/api/projects/:id/approve", (req, res) => {
  const project = projects.get(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found." });
  if (!project.script) return res.status(409).json({ error: "There is no generated script to approve yet." });
  project.approval = "approved_for_next_stage";
  project.status = "approved";
  res.json(project);
});



// Kling 4.0 Flash integration. API credentials stay server-side in Render.
const KLING_BASE_URL = "https://api-singapore.klingai.com";

app.post("/api/kling/video", async (req, res) => {
  if (!process.env.KLING_API_KEY) {
    return res.status(503).json({ error: "KLING_API_KEY puuttuu Renderin Environment-asetuksista." });
  }
  const prompt = String(req.body.prompt || "").trim().slice(0, 20000);
  const duration = Number(req.body.duration || 5);
  const aspectRatio = String(req.body.aspect_ratio || "9:16");
  const resolution = String(req.body.resolution || "720p");
  const allowedRatios = new Set(["9:16", "16:9", "1:1", "4:3", "3:4", "21:9", "adaptive"]);
  const references = Array.isArray(req.body.references) ? req.body.references : [];
  if (prompt.length < 10) return res.status(400).json({ error: "Kirjoita vähintään 10 merkin videokuvaus." });
  if (!Number.isInteger(duration) || duration < 3 || duration > 20) {
    return res.status(400).json({ error: "Kling 4.0 Flash tukee 3–20 sekunnin videoita." });
  }
  if (!allowedRatios.has(aspectRatio)) return res.status(400).json({ error: "Kuvasuhde ei ole tuettu." });
  if (resolution !== "720p") return res.status(400).json({ error: "Kling 4.0 Flash tukee tässä integraatiossa vain 720p-laatua." });
  if (references.length > 10) return res.status(400).json({ error: "Kling hyväksyy enintään 10 referenssikuvaa yhdessä tehtävässä." });

  let totalBytes = 0;
  const contents = [{ type: "prompt", text: prompt }];
  for (let i = 0; i < references.length; i++) {
    const ref = references[i] || {};
    const match = typeof ref.data === "string" && ref.data.match(/^data:(image\\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return res.status(400).json({ error: "Referenssikuva "+(i+1)+" ei ole kelvollinen JPEG- tai PNG-kuva." });
    const bytes = Buffer.from(match[2], "base64");
    totalBytes += bytes.length;
    if (bytes.length > 8 * 1024 * 1024) return res.status(400).json({ error: "Yksittäinen referenssikuva saa olla enintään 8 Mt." });
    if (totalBytes > 24 * 1024 * 1024) return res.status(400).json({ error: "Referenssikuvien yhteiskoko saa olla enintään 24 Mt." });
    const character = String(ref.character || "hahmo").slice(0, 40);
    const id = "Image" + (i + 1);
    contents.push({ type: "refer_image", url: ref.data, id });
    contents[0].text += "\\n\\n@" + id + " = " + character + ": käytä tätä kuvaa tämän hahmon virallisena ulkonäköreferenssinä. Säilytä kasvot, hiukset, vaatteet, värit ja tunnistettavat yksityiskohdat. Älä sekoita hahmoa muihin.";
  }

  try {
    const upstream = await fetch(KLING_BASE_URL + "/omni-video/kling-4.0-flash", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + process.env.KLING_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        contents,
        settings: { duration, resolution, aspect_ratio: aspectRatio },
        options: { watermark_info: { enabled: false } }
      })
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok || data.code !== 0 || !data.data?.id) {
      console.error("Kling create task failed:", upstream.status, data.message || data.code || "Unknown error");
      return res.status(upstream.status >= 400 ? upstream.status : 502).json({
        error: data.message || "Kling ei hyväksynyt videotehtävää. Tarkista API-avaimen oikeudet ja Kling-tilin saldo."
      });
    }
    res.status(202).json({
      taskId: data.data.id,
      status: data.data.status,
      message: "Kling vastaanotti videotehtävän Omni Reference -tilassa. Mukana referenssikuvia: " + references.length
    });
  } catch (error) {
    console.error("Kling request error:", error.message);
    res.status(502).json({ error: "Yhteys Klingiin epäonnistui. Yritä myöhemmin uudelleen." });
  }
});

app.get("/api/kling/tasks/:id", async (req, res) => {
  if (!process.env.KLING_API_KEY) {
    return res.status(503).json({ error: "KLING_API_KEY puuttuu Renderin Environment-asetuksista." });
  }
  const taskId = String(req.params.id || "").trim();
  if (!/^[a-zA-Z0-9_-]{5,100}$/.test(taskId)) {
    return res.status(400).json({ error: "Virheellinen Kling-tehtävätunnus." });
  }
  try {
    const upstream = await fetch(KLING_BASE_URL + "/tasks?task_ids=" + encodeURIComponent(taskId), {
      headers: {
        "Authorization": "Bearer " + process.env.KLING_API_KEY,
        "Content-Type": "application/json"
      }
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok || data.code !== 0) {
      console.error("Kling task query failed:", upstream.status, data.message || data.code || "Unknown error");
      return res.status(upstream.status >= 400 ? upstream.status : 502).json({
        error: data.message || "Kling-tehtävän tilan haku epäonnistui."
      });
    }
    const task = Array.isArray(data.data) ? data.data[0] : null;
    if (!task) return res.status(404).json({ error: "Kling-tehtävää ei löytynyt." });
    res.json({
      taskId: task.id,
      status: task.status,
      message: task.message || "",
      outputs: (task.outputs || []).map(output => ({
        type: output.type,
        url: output.url,
        duration: output.duration
      }))
    });
  } catch (error) {
    console.error("Kling task query error:", error.message);
    res.status(502).json({ error: "Yhteys Klingiin epäonnistui tehtävän tilaa haettaessa." });
  }
});

app.listen(PORT, () => console.log("AI VIDEO EMPIRE listening on port " + PORT));
