const width = 612;
const height = 792;
const scale = 3;
const margin = 38;
const contentWidth = width - margin * 2;
const right = width - margin;
const ink = "#152839";
const muted = "#426078";
const teal = "#14615a";
const line = "#d5e0e7";

function createPage() {
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d", {alpha:false});
  if (!ctx) throw new Error("This browser could not draw the PDF.");
  ctx.scale(scale,scale);
  const textRuns = [];

  function font(size,weight) {
    ctx.font = weight+" "+size+"px 'Segoe UI', Arial, sans-serif";
  }

  function rect(x,y,w,h,color) {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,w,h);
  }

  function text(value,x,y,{size=10,weight=400,color=ink,align="left"}={}) {
    font(size,weight);
    ctx.fillStyle = color;
    const measured = ctx.measureText(value).width;
    const left = align === "right" ? x-measured : x;
    ctx.fillText(value,left,y);
    if (value.trim()) textRuns.push({value,left,y,size});
  }

  function fit(value,maxWidth,{size=10,weight=400,lines=1}={}) {
    font(size,weight);
    const content = String(value ?? "").replace(/\s+/g," ").trim();
    const words = content.split(" ");
    const rows = [];
    let buffer = "";
    for (const word of words) {
      const candidate = buffer ? buffer+" "+word : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        buffer = candidate;
        continue;
      }
      if (buffer) rows.push(buffer);
      buffer = "";
      for (const character of word) {
        if (ctx.measureText(buffer+character).width > maxWidth && buffer) {
          rows.push(buffer);
          buffer = "";
        }
        buffer += character;
      }
    }
    if (buffer) rows.push(buffer);
    if (rows.length <= lines) return rows;
    const last = Array.from(rows[lines-1]);
    while (last.length && ctx.measureText(last.join("")+"…").width > maxWidth) last.pop();
    return [...rows.slice(0,lines-1),last.join("").trimEnd()+"…"];
  }

  function wrapped(value,x,y,maxWidth,options={}) {
    const rows = fit(value,maxWidth,options);
    const leading = options.leading ?? (options.size ?? 10)+3;
    for (const [index,row] of rows.entries()) text(row,x,y+index*leading,options);
    return rows.length * leading;
  }

  rect(0,0,width,height,"#ffffff");
  return {canvas,textRuns,fit,rect,text,wrapped};
}

function prettyDate(value) {
  const day = new Date(value);
  return Number.isNaN(day.getTime()) ? "Time unavailable" : day.toISOString().slice(0,16).replace("T"," ")+" UTC";
}

function sourceLabel(sourceKind) {
  const label = String(sourceKind ?? "").toLowerCase();
  if (label === "example") return "example";
  if (label.includes("starter")) return "challenge starter";
  if (label === "edited") return "edited source";
  return "source label unavailable";
}

function drawReport(page,report,{name,id}) {
  const {text,fit,wrapped,rect} = page;
  const {quiz,coding,answers,sections} = report;
  rect(0,0,width,6,teal);
  text("ASSEMBLY STUDIO WITH JULIE",margin,36,{size:9,weight:700,color:teal});
  text("Graded practice results",margin,68,{size:29,weight:700});
  wrapped(report.scopeTitle+"  ·  Practice Version "+report.version,margin,87,contentWidth,{size:11,weight:600,color:muted});
  rect(margin,99,contentWidth,1,line);

  function identity(value,x,fieldWidth) {
    const options = {size:13,weight:600,lines:3,leading:16};
    while (options.size > 8 && fit(value,fieldWidth,{...options,lines:Infinity}).length > options.lines) {
      options.size -= 0.5;
      options.leading -= 0.5;
    }
    return wrapped(value,x,132,fieldWidth,options);
  }
  const idX = margin+329;
  text("STUDENT NAME",margin,115,{size:8,weight:700,color:muted});
  text("STUDENT ID",idX,115,{size:8,weight:700,color:muted});
  const nameHeight = identity(name,margin,305);
  const idHeight = identity(id,idX,right-idX);
  let y = 133+Math.max(16,nameHeight,idHeight);

  rect(margin,y,261,58,"#e9f5f1");
  rect(margin+275,y,261,58,"#edf2f7");
  text("QUIZ SCORE",margin+12,y+16,{size:8.5,weight:700,color:teal});
  text(quiz.earned+" / "+quiz.total+"  ("+quiz.percent+"%)",margin+12,y+39,{size:21,weight:700,color:teal});
  text(quiz.checked+" questions checked",margin+12,y+52,{size:8,color:muted});
  text("LC-3 CASE CHECKS",margin+287,y+16,{size:8.5,weight:700,color:muted});
  const coded = coding.total > 0;
  text(coded ? coding.passed+" / "+coding.total : "Awaiting checks",margin+287,y+39,{size:coded ? 21 : 16,weight:700});
  if (coded) text("Passed cases from the latest checks",margin+287,y+52,{size:8,color:muted});
  y += 75;
  text("Scoring",margin,y,{size:9,weight:700});
  wrapped("Each correct answer checked before revealing its explanation earns one point. Hints and retries are allowed.",margin,y+13,contentWidth,
    {size:9,color:muted,lines:2,leading:12});

  y += 42;
  text("Assignment scores",margin,y,{size:13,weight:700});
  y += 10;
  rect(margin,y,contentWidth,18,"#edf2f7");
  text("Assignment",margin+8,y+12,{size:8.5,weight:700});
  text("Checked",right-70,y+12,{size:8.5,weight:700,align:"right"});
  text("Points",right-8,y+12,{size:8.5,weight:700,align:"right"});
  y += 18;
  for (const section of sections) {
    wrapped(section.title,margin+8,y+13,contentWidth-166,{size:9.5,weight:600});
    text(String(section.checked),right-70,y+13,{size:9.5,align:"right"});
    text(section.earned+" / "+section.total,right-8,y+13,{size:9.5,weight:700,align:"right"});
    rect(margin,y+17,contentWidth,0.7,line);
    y += 18;
  }

  if (coded) {
    y += 19;
    text("LC-3 results",margin,y,{size:12,weight:700});
    for (const check of coding.checks.slice(0,2)) {
      y += 14;
      wrapped(check.title+"  ·  "+sourceLabel(check.sourceKind),margin,y,contentWidth-78,{size:9,color:muted});
      text(check.passed+" / "+check.total+" passed",right,y,{size:9,weight:700,align:"right"});
    }
    if (coding.checks.length > 2) {
      y += 13;
      text((coding.checks.length-2)+" more LC-3 checks in the activity log.",margin,y,{size:8.5,color:muted});
    }
  }

  y += 24;
  text("Checked answers",margin,y,{size:13,weight:700});
  if (!answers.length) {
    text("Quiz answers await checking.",margin,y+15,{size:9.5,color:muted});
  }
  let shown = 0;
  const promptWidth = contentWidth-14;
  const latestContentY = 728;
  for (const result of answers.slice(0,6)) {
    const prompt = fit(result.prompt || result.questionTitle,promptWidth,{size:9,lines:2});
    const student = fit("Student answer: "+result.answer,promptWidth,{size:9.5,weight:600,lines:2});
    const rowHeight = 18+prompt.length*11+student.length*12;
    if (y+rowHeight > latestContentY) break;
    y += 5;
    rect(margin,y,contentWidth,0.65,line);
    y += 12;
    wrapped(result.questionTitle,margin+2,y,contentWidth-160,{size:9,weight:700});
    wrapped(result.status,right,y,145,{size:8,weight:600,color:result.earned ? teal : muted,align:"right"});
    for (const string of prompt) {
      y += 11;
      text(string,margin+2,y,{size:9,color:muted});
    }
    for (const string of student) {
      y += 12;
      text(string,margin+2,y,{size:9.5,weight:600});
    }
    shown++;
  }

  rect(margin,742,contentWidth,0.7,line);
  if (answers.length) {
    text("Showing "+shown+" of "+answers.length+" checked answers. Full prompts and evidence are in the activity log.",
      margin,756,{size:8.5,color:muted});
  } else {
    text("Full prompts and evidence are in the activity log.",margin,756,{size:8.5,color:muted});
  }
  text("Generated in Assembly Studio · "+prettyDate(report.exportedAt),margin,772,{size:8,color:muted});
  text("1 / 1",right,772,{size:8,color:muted,align:"right"});
}

function utf16Hex(value) {
  let result = "FEFF";
  for (let index=0; index<value.length; index++) result += value.charCodeAt(index).toString(16).padStart(4,"0");
  return result;
}

function searchableText(runs) {
  // ActualText preserves Unicode while the image supplies each visible glyph.
  return runs.map(({value,left,y,size})=>{
    const ascii = value.replace(/[^\x20-\x7e]/g,"?");
    const hex = Array.from(ascii,char=>char.charCodeAt(0).toString(16).padStart(2,"0")).join("");
    const baseline = (height-y).toFixed(2);
    return "/Span << /ActualText <"+utf16Hex(value)+"> >> BDC\nBT /F1 "+size+
      " Tf 3 Tr 1 0 0 1 "+left.toFixed(2)+" "+baseline+" Tm <"+hex+"> Tj ET\nEMC";
  }).join("\n");
}

function pdfBytes(jpeg,runs) {
  const encoder = new TextEncoder();
  const parts = [];
  let length = 0;
  const offsets = [0];
  function push(part) {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    parts.push(bytes);
    length += bytes.byteLength;
  }
  function object(number,body,stream) {
    offsets[number] = length;
    push(number+" 0 obj\n"+body);
    if (stream) {
      push("\nstream\n");
      push(stream);
      push("\nendstream");
    }
    push("\nendobj\n");
  }
  const drawing = encoder.encode("q "+width+" 0 0 "+height+" 0 0 cm /PageImage Do Q\n"+searchableText(runs));

  push("%PDF-1.4\n");
  push(new Uint8Array([37,226,227,207,211,10]));
  object(1,"<< /Type /Catalog /Pages 2 0 R >>");
  object(2,"<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(3,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+width+" "+height+"] "+
    "/Resources << /XObject << /PageImage 4 0 R >> /Font << /F1 6 0 R >> >> /Contents 5 0 R >>");
  object(4,"<< /Type /XObject /Subtype /Image /Width "+(width*scale)+" /Height "+(height*scale)+
    " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+jpeg.byteLength+" >>",jpeg);
  object(5,"<< /Length "+drawing.byteLength+" >>",drawing);
  object(6,"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  object(7,"<< /Title (Assembly Studio graded practice results) /Creator (Assembly Studio with Julie) >>");
  const xref = length;
  const rows = offsets.slice(1).map(offset=>String(offset).padStart(10,"0")+" 00000 n \n").join("");
  push("xref\n0 "+offsets.length+"\n0000000000 65535 f \n"+rows+
    "trailer\n<< /Size "+offsets.length+" /Root 1 0 R /Info 7 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
  return new Blob(parts,{type:"application/pdf"});
}

export async function createPracticeReportPdf(report,student) {
  const page = createPage();
  drawReport(page,report,student);
  const jpeg = await new Promise((resolve,reject)=>{
    page.canvas.toBlob(blob=>{
      if (blob) resolve(blob);
      else reject(new Error("This browser could not create the PDF image."));
    },"image/jpeg",0.98);
  });
  return pdfBytes(new Uint8Array(await jpeg.arrayBuffer()),page.textRuns);
}
