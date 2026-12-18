const express = require("express");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const projects = new Map();

app.use(express.json({ limit: "1mb" }));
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

app.listen(PORT, () => console.log("AI VIDEO EMPIRE listening on port " + PORT));
