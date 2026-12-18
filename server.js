const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/healthz", (_req, res) => {
  res.json({ status: "ok", app: "AI VIDEO EMPIRE" });
});

app.get("/api/status", (_req, res) => {
  res.json({
    project: "AI VIDEO EMPIRE",
    mode: "dashboard",
    publishing: "manual approval required",
    agents: [
      "Trend Radar",
      "Clone Builder",
      "Trend Hunter",
      "Script AI",
      "Visual AI",
      "Voice AI",
      "Editor AI",
      "Publisher AI",
      "Growth AI"
    ]
  });
});

app.listen(PORT, () => {
  console.log(`AI VIDEO EMPIRE listening on port ${PORT}`);
});
