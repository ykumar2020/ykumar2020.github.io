const storagePrefix = "assembly-studio.practice-activity.v1";

export function createPracticeActivity(storage) {
  let writable = Boolean(storage);
  const attemptKey = storagePrefix + ".attempts";
  const timelines = new Map();

  function read(key) {
    let raw;
    try {
      raw = storage?.getItem(key);
    } catch {
      writable = false;
    }
    if (!raw) return [];
    try {
      const value = JSON.parse(raw);
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  function write(key,value) {
    if (!writable) return;
    try {
      storage.setItem(key,JSON.stringify(value));
    } catch {
      writable = false;
    }
  }

  const attempts = new Map(read(attemptKey).filter(item=>
    Array.isArray(item) && typeof item[0] === "string" &&
    typeof item[1]?.value === "string" && typeof item[1]?.status === "string"));

  function entryKey(version) {
    return storagePrefix + ".version." + version;
  }

  function timeline(version) {
    const key = String(version);
    if (!timelines.has(key)) {
      timelines.set(key,read(entryKey(key)).filter(item=>typeof item?.kind === "string" && typeof item.at === "string"));
    }
    return timelines.get(key);
  }

  function remember(key,{value,status}) {
    attempts.set(key,{value,status});
    write(attemptKey,[...attempts]);
  }

  function add(version,entry) {
    const rows = timeline(version);
    const current = {...entry,lines:[...(entry.lines ?? [])],at:new Date().toISOString()};
    const previous = rows.at(-1);
    if (current.kind === "step" && previous?.kind === "step" && current.loadId &&
        previous.loadId === current.loadId && previous.topicId === current.topicId &&
        previous.questionId === current.questionId) {
      rows[rows.length-1] = {
        ...current,
        count:(previous.count ?? 1)+1,
        firstAt:previous.firstAt ?? previous.at,
        firstLines:previous.firstLines ?? previous.lines,
      };
    } else {
      rows.push(current);
    }
    write(entryKey(String(version)),rows);
  }

  return {
    attempts,
    remember,
    add,
    entries:version=>timeline(version).slice(),
    get persistent() { return writable; },
  };
}

function readable(text) {
  return String(text ?? "").replace(/\r\n?/g,"\n").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,
    character=>"\\x"+character.charCodeAt(0).toString(16).padStart(2,"0"));
}

function singleLine(text) {
  return readable(text).replaceAll("\n","\\n");
}

function printTime(value) {
  if (!value) return "Time unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Time unavailable" : date.toISOString();
}

function indented(lines,prefix="    ") {
  if (!Array.isArray(lines)) return [];
  return lines.flatMap(line=>readable(line).split("\n").map(part=>prefix+part));
}

export function formatPracticeActivity({version,scopeTitle,sections,entries,grade,exportedAt=new Date()}) {
  const lines = [
    "Assembly Studio with Julie",
    "Canvas activity log",
    "",
    "Practice version " + singleLine(version),
    "Scope — " + singleLine(scopeTitle ?? "Whole version"),
    "Exported " + printTime(exportedAt),
    "The student's browser generated this log for manual submission. Timestamps are UTC.",
    "",
    "Practice progress",
  ];
  for (const {title,total,checked,solved} of sections) {
    lines.push("  "+singleLine(title)+" — "+checked+" of "+total+" checked, "+solved+" solved");
  }
  if (grade) {
    const quiz = grade.quiz;
    lines.push("","Practice grade",
      "  Quiz "+quiz.earned+" / "+quiz.total+" ("+quiz.percent+"%)",
      "  Correct answers checked before revealing the explanation earn one point.");
    if (grade.coding.total) {
      lines.push("  LC-3 cases "+grade.coding.passed+" / "+grade.coding.total+" passed");
      for (const check of grade.coding.checks) {
        lines.push("    "+singleLine(check.title)+" — "+check.passed+" / "+check.total+" passed ("+singleLine(check.sourceKind)+")");
      }
    }
    if (grade.answers.length) {
      lines.push("","Checked questions and answers");
      for (const answer of grade.answers) {
        lines.push("","  "+singleLine(answer.topicTitle+" / "+answer.questionTitle),
          ...indented([answer.prompt]));
        if (answer.code) lines.push("    Code or data",...indented([answer.code],"      "));
        lines.push("    Student answer: "+singleLine(answer.answer),
          "    "+singleLine(answer.status)+" — "+answer.earned+" / 1 point");
      }
    }
  }
  lines.push("","Recorded activity");
  if (entries.length === 0) lines.push("  No activity recorded in this scope.");
  for (const [index,entry] of entries.entries()) {
    const question = [entry.topicTitle ?? entry.topicId,entry.questionTitle ?? entry.questionId].filter(Boolean);
    lines.push("",String(index+1)+". "+singleLine(question.join(" / ")));
    if (entry.count > 1) {
      lines.push("  Step sequence — "+entry.count+" clicks. First and latest snapshots follow.",
        "  First Step — "+printTime(entry.firstAt),...indented(entry.firstLines),
        "  Latest Step — "+printTime(entry.at),...indented(entry.lines));
    } else {
      lines.push("  "+printTime(entry.at)+" — "+singleLine(entry.label ?? entry.kind),...indented(entry.lines));
    }
    if (entry.source !== undefined) {
      lines.push("  LC-3 source for this action",...indented([entry.source],"    | "));
    }
  }
  return lines.join("\n")+"\n";
}
