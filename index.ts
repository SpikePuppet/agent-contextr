import * as robotstxt from "@flyyer/robotstxt";
import type { Guard } from "./types";
import { sleep } from "bun";
import { test, chromium } from "playwright/test";

// Let's do a little scraper. First, we need to read in some URL's from a file to act as seed data, then
// load those into our URL Frontier - this is literally just a queue we use to manage URL's. Since we're not
// doing more than one domain at a time, this can work well.
const seedData = Bun.file("./seed.txt");
const urls = (await seedData.text()).split("\n");

const frontier = [...urls];

// Set up robots.txt guards so we can make sure we're being polite
let guard: Guard | null = null;
function isAllowed(path: string, userAgent?: string): boolean {
  const rule = guard?.isAllowedBy(path, userAgent);
  if (rule) {
    return rule.allow;
  }
  return true;
}

// we need a cache of robots.txt files - let's do this in memory first then come back to it later
const robotsCache = new Map<string, robotstxt.ParsedResult>();

// Great, now we need to start pulling down data from each. Probably need to start thinking about robots.txt also.
// First, let's pull up the robots.txt file
while (frontier.length > 0) {
  const url = frontier[0];
  console.log(`Crawling ${url}`);
  if (url == null) {
    console.log("No URL?");
    break;
  }

  // TODO: Error checking
  const parsedUrl = new URL(url);
  const robots = await fetch(new URL("/robots.txt", parsedUrl.origin));
  const robotsTxt = await robots.text();
  const parsedRobots = robotsCache.has(parsedUrl.origin)
    ? robotsCache.get(parsedUrl.origin)
    : robotstxt.PARSE(robotsTxt);

  if (parsedRobots != null) {
    // Yep we're duplicating, it's fine. Right now we just want this to go through
    if (!robotsCache.has(parsedUrl.origin)) {
      robotsCache.set(parsedUrl.origin, parsedRobots);
    }
    guard = robotstxt.GUARD(parsedRobots.groups);
  }

  const pageUrl = new URL(frontier.shift()!);
  await parseWebPage(pageUrl);
  await sleep(20000);
}

async function parseWebPage(url: URL) {
  const data = await fetch(url);
  const pageData = await data.text();
  const parsedDom = new HTMLRewriter().on("a", {
    element(a) {
      try {
        const value = new URL(a.getAttribute("href") ?? "");
        frontier.push(value.toString());
      } catch (err) {
        if (err instanceof TypeError) {
          // Do nothing, this is fine
          //   console.log("Invalid URL");
        }
      }
    },
  });
  parsedDom.transform(pageData);

  Bun.write(`./pages/${url.pathname}`, pageData);
}
