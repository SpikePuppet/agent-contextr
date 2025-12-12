// Let's do a little scraper. First, we need to read in some URL's from a file to act as seed data, then
// load those into our URL Frontier - this is literally just a queue we use to manage URL's. Since we're not
// doing more than one domain at a time, this can work well.
const seedData = Bun.file("./seed.txt");
const urls = (await seedData.text()).split("\n");

const frontier = [...urls];

// Great, now we need to start pulling down data from each. Probably need to start thinking about robots.txt also.
