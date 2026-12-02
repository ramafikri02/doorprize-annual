// Actual stage markup and styles, rendered directly without a server.
import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { stageHTML } from "../src/stage.ts";
const css = await fs.readFile("src/styles.css", "utf8") + await fs.readFile("src/effects.css", "utf8");
const browser = await chromium.launch();
const state = {eventId:"demo", revision:1, title:"Annual Meeting", year:"2026", status:"live", phase:"confirmed", roundId:"r", entries:[], duration:5, winner:"Eka Lestari", gift:{name:'Smart TV 43”'}, confirmed:true, soundEnabled:false, endsAt:0};
try {
  const page = await browser.newPage();
  await fs.mkdir("test-results/spotlight", {recursive:true});
  for (const [label,width,height,compact] of [["projector",1920,1080,false],["projector-wide",1728,879,false],["preview",1440,900,true],["mobile",390,844,false]]) {
    await page.setViewportSize({width,height});
    await page.setContent(`<style>${css}</style><body class="${compact?'':'projector'}">${compact?'<div style="width:780px">':''}${stageHTML(state,compact,10000)}${compact?'</div>':''}</body>`);
    const boxes = await page.evaluate(() => {
      const box = selector => {const r=document.querySelector(selector).getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height,left:r.left,width:r.width};};
      return {stage:box('.stage'),beam:box('.spotlight-beam')};
    });
    await page.screenshot({path:`test-results/spotlight/${label}.png`});
    console.log(label,JSON.stringify(boxes));
    assert.ok(boxes.beam.top <= boxes.stage.top + 2, `${label}: spotlight must start at top of stage`);
    assert.ok(boxes.beam.bottom >= boxes.stage.bottom - 2, `${label}: spotlight must reach bottom of stage`);
    assert.ok(Math.abs(boxes.beam.left + boxes.beam.width/2 - (boxes.stage.left+boxes.stage.width/2))<2, `${label}: beam must remain centered`);
  }
  console.log('PASS: full-height spotlight in projector, preview and mobile; no server.');
} finally {await browser.close();}
