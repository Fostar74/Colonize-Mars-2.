const express = require("express");
const cors = require("cors");
const path = require("path");
const {holidayStatus,restrictHolidayAccess}=require("./src/shared/holidayAccess");

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json({ limit: "128kb" }));

app.get("/health", (req, res) => res.json({ status: "ok" }));
app.get("/holiday-status",(req,res)=>res.set("Cache-Control","no-store").json(holidayStatus()));

// Assets and the SPA shell stay available for the signed-out holiday notice.
const buildDir = path.join(__dirname, "build");
app.use(express.static(buildDir));
const authRoutes = require("./routes/auth");
app.use((req,res,next)=>req.path==="/"&&(req.method==="GET"||req.method==="HEAD")
  ?next():restrictHolidayAccess(req,res,next));
app.use(authRoutes);
app.get("/{*path}", (req, res, next) => {
  if (path.extname(req.path)) return res.status(404).send("Not found");
  res.sendFile(path.join(buildDir, "index.html"), err => { if (err) next(err); });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server is listening on port ${PORT}`);
});
