// Stand-in for the Anthropic API in end-to-end tests. It answers by image size, in the real response format.
import { createServer } from "node:http";
import sharp from "sharp";
const say = (en, hi, hinglish) => ({ en, hi, hinglish });
const thing = (label, label_hi, box_2d, spot, area_box_2d, appearance = "", synonyms = []) => ({ label, label_hi, synonyms, appearance, box_2d, area: say("on the wooden table", "लकड़ी की मेज़ पर", "lakdi ki table par"), area_box_2d, spot, confidence: 0.93 });
const LEFT = say("left of the laptop", "लैपटॉप के बाईं तरफ़", "laptop ke left mein"), CUP = say("next to the cup", "कप के पास", "cup ke paas");
const PHOTOS = {
  "1000x750": [thing("car key", "कार की चाबी", [120, 480, 260, 560], LEFT, [40, 380, 960, 720], "black key, red tag", ["chaabi", "gaadi ki chaabi"]), thing("laptop", "लैपटॉप", [400, 300, 720, 560], CUP, null)],
  "900x700": [thing("car key", "कार की चाबी", [600, 420, 720, 490], CUP, [40, 340, 860, 680], "black key, red tag")],
  "800x700": [thing("car key", "कार की चाबी", [100, 420, 220, 490], CUP, null, "black key"), thing("key", "चाबी", [500, 580, 640, 640], CUP, null, "steel key")],
};
const TORCH = thing("torch", "टॉर्च", [700, 100, 780, 160], CUP, null, "black torch, half hidden");
let frames = 0;
createServer(async (req, res) => {
  let raw = ""; for await (const c of req) raw += c;
  const body = JSON.parse(raw), system = String(body.system), images = body.messages[0].content.filter((c) => c.type === "image"); let out;
  if (system.startsWith("You catalogue")) { const m = await sharp(Buffer.from(images[0].source.data, "base64")).metadata(); out = { objects: PHOTOS[`${m.width}x${m.height}`] ?? [] }; await new Promise((r) => setTimeout(r, 400)); }
  else if (system.startsWith("You search")) { out = { objects: JSON.stringify(body.messages).includes("cannot find this: \\\"Torch") ? [TORCH] : [] }; await new Promise((r) => setTimeout(r, 700)); }
  else if (system.startsWith("You check")) out = JSON.stringify(body.messages).includes("asked for \\\"Torch") ? { what_it_is: "torch", same_kind: "yes" } : { what_it_is: "scissors", same_kind: "no" };
  else if (system.startsWith("You answer")) out = { answer: "It looks closed in this photo.", spoken: "It looks closed in this photo." };
  else if (system.startsWith("You decide")) out = JSON.stringify(body).includes("red tag") ? { same: "yes", confidence: 0.95 } : { same: "unsure", confidence: 0.5 };
  else if (system.startsWith("You help")) out = ++frames > 1 ? { item_box_2d: [100, 100, 300, 250], item_confidence: 0.9, landmark_box_2d: null, landmark_name: null } : { item_box_2d: null, item_confidence: 0, landmark_box_2d: [50, 200, 500, 400], landmark_name: say("table", "मेज़", "table") };
  else if (system.startsWith("You count")) { const on = say("on the wooden table", "लकड़ी की मेज़ पर", "lakdi ki table par"), one = (box_2d, more = {}) => ({ photo: 1, box_2d, where: on, sure: true, partly_hidden: false, seen_before: false, ...more }); out = { name: say("car keys", "कार की चाबियां", "car keys"), objects: [one([120, 480, 260, 560]), one([600, 100, 700, 160], { partly_hidden: true }), one([800, 100, 900, 160], { sure: false })] }; }
  else if (system.startsWith("You map") && JSON.stringify(body.messages).includes("red tag to open")) out = { matches: [{ number: Number(/(\d+): car key/.exec(JSON.stringify(body.messages))[1]), fits: "all" }] };
  else out = { matches: [] };
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ id: "msg_test", type: "message", role: "assistant", model: body.model, content: [{ type: "text", text: JSON.stringify(out) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }));
}).listen(4010, "127.0.0.1", () => console.log("ai ready"));
