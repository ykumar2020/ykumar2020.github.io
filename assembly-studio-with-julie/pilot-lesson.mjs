const intro = document.getElementById("lesson-intro");
const followup = document.getElementById("lesson-followup");
const back = document.getElementById("lesson-back");
const skip = document.getElementById("wave-skip");
const binding = document.getElementById("lesson-binding");
const dashboardTitle = document.title;
const expectedSource = "65d7ec02ec06411821706b92ddd50eeeddf25399172e012738b0619d00c9cd0b";
const expectedImage = "d44db03c8b6f6238e3db735bc25e1dbf922e01aeaa95fba57cdd3d3ee71a7777";

export async function verifyPilotPreset(program) {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Open the student lesson over HTTPS or on localhost to verify its preset.");
  }
  const hash = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),
    value=>value.toString(16).padStart(2,"0")).join("");
  const encoder = new TextEncoder();
  const [source,assembly,image] = await Promise.all([
    hash(encoder.encode(program.source)),
    hash(encoder.encode(program.assembly)),
    hash(Uint8Array.from(atob(program.binary),value=>value.charCodeAt(0))),
  ]);
  if (source !== expectedSource || assembly !== expectedSource || image !== expectedImage) {
    throw new Error("The saved preset differs from the reviewed lesson. Open the machine comparison for the current catalog.");
  }
}

export function setPilotLesson(enabled) {
  document.body.toggleAttribute("data-pilot-lesson", enabled);
  intro.hidden = !enabled;
  followup.hidden = !enabled;
  back.hidden = !enabled;
  skip.href = enabled ? "#lesson-intro" : "#machines";
  skip.textContent = enabled ? "Skip to the lesson" : "Skip to assembly choices";
  document.title = enabled ? "Repeated addition | Assembly Studio with Julie" : dashboardTitle;
}

export function updatePilotBinding(eligible) {
  binding.dataset.eligible = String(eligible);
  const message = eligible
    ? "Guide matches the original ASJ32 V01 example."
    : "Preset predictions and checkpoints are unavailable for this revision. Restore example to return to the original guide.";
  if (binding.textContent !== message) binding.textContent = message;
}
