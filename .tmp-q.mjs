import mongoose from "mongoose";
import fs from "node:fs";
const uri = fs.readFileSync(".env.local","utf8").match(/^MONGODB_URI=(.*)$/m)[1].trim().replace(/^"|"$/g,"");
await mongoose.connect(uri);
const p = await mongoose.connection.db.collection("projects").findOne({ _id: new mongoose.Types.ObjectId(process.argv[2]) });
console.log("voice:", JSON.stringify(p.voice), "chars:", JSON.stringify(p.characterIds));
p.script.scenes.forEach((s, i) => console.log(i+1, JSON.stringify(s.dialogue.map(d=>[d.speaker,d.line])), "|", JSON.stringify((s.voiceLines||[]).map(v=>[v.text,v.start,v.end])), s.voiceDuration));
await mongoose.disconnect();
