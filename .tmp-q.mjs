import mongoose from "mongoose";
import fs from "node:fs";
const uri = fs.readFileSync(".env.local","utf8").match(/^MONGODB_URI=(.*)$/m)[1].trim().replace(/^"|"$/g,"");
await mongoose.connect(uri);
const p = await mongoose.connection.db.collection("projects").findOne({ _id: new mongoose.Types.ObjectId(process.argv[2]) });
console.log("ROLES:", (p.roles||[]).map(r=>`${r.name}=${r.role}`).join(", "));
if (!p.script) { console.log("no script yet"); process.exit(0); }
console.log("CAST BIBLE:"); for (const c of p.script.characters ?? []) console.log(" -", c.name + ":", c.look);
p.script.scenes.forEach((s, i) => console.log(`${i+1}. ${s.visual}\n   ${(s.dialogue||[]).map(d=>d.speaker+": "+d.line).join(" / ")}`));
await mongoose.disconnect();
