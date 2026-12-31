// Sample data: ALL FICTIONAL.
//
// This payload replaces the real headline edition the original app
// was populated with. Every headline, outlet, and summary below is
// invented; the outlets are fictional ("The Sample Gazette",
// "Example News Wire", "The Daily Example") and the article URLs
// point at example.com, which never resolves to a real article.
//
// The shape is exactly the `publishStories` ingest shape (one item
// per story). To demo the app, pass `SAMPLE_STORIES` to the
// `publishStories` action once and the stored edition will render
// these stories, newest first, with the first as the top story.

export const SAMPLE_STORIES = {
  stories: [
    {
      headline: "Sample City Council Approves the Fictional Riverwalk Plan",
      source: "The Sample Gazette",
      section: "Local",
      summary:
        "The Sample City Council voted on Tuesday to approve the Riverwalk Plan, a fictional proposal to add walking paths and benches along the Example River. Supporters called it a win for public space. The plan is invented for this template and describes no real vote, place, or project.",
      url: "https://example.com/sample-riverwalk-plan",
      publishedAt: "2026-12-06T15:30:00.000Z",
    },
    {
      headline: "Example Robotics Team Unveils a Sorting Machine for Libraries",
      source: "Example News Wire",
      section: "Technology",
      summary:
        "A student robotics team in Example Town demonstrated a machine that sorts returned library books by size and color. Librarians in the demonstration were fictional, and the machine exists only in this sample story. The team said a real version would need far more testing than the demo suggested.",
      url: "https://example.com/example-robotics-sorting-machine",
      publishedAt: "2026-12-06T13:05:00.000Z",
    },
    {
      headline: "The Daily Example Tests Four Umbrellas So You Do Not Have To",
      source: "The Daily Example",
      section: "Consumer",
      summary:
        "In a lighthearted and entirely invented test, The Daily Example compared four sample umbrellas under a garden sprinkler. The cheapest umbrella won, to nobody's surprise and no reader's benefit, because none of the products are real. The full fictional rankings are at the link.",
      url: "https://example.com/daily-example-umbrella-test",
      publishedAt: "2026-12-06T11:20:00.000Z",
    },
    {
      headline: "Fictional Farmers Market Adds a Second Weekend Day",
      source: "The Sample Gazette",
      section: "Local",
      summary:
        "Organizers of the fictional Example Street Farmers Market announced a second weekend day for the sample season. The market, its vendors, and its produce are all invented for this template. Any resemblance to a real market schedule is a coincidence of the calendar.",
      url: "https://example.com/sample-farmers-market-second-day",
      publishedAt: "2026-12-05T18:45:00.000Z",
    },
    {
      headline: "Sample Orchestra Announces a Free Outdoor Concert Series",
      source: "Example News Wire",
      section: "Arts",
      summary:
        "The Sample Orchestra, a fictional ensemble, announced a series of free outdoor concerts for the sample summer. No real orchestra, venue, or date is involved. The announcement lists three invented programs and one encore nobody requested.",
      url: "https://example.com/sample-orchestra-concert-series",
      publishedAt: "2026-12-05T16:10:00.000Z",
    },
    {
      headline: "Study Finds Sample Commuters Prefer Window Seats, Surprising No One",
      source: "The Daily Example",
      section: "Science",
      summary:
        "A fictional study of 400 imaginary commuters found that most preferred a window seat on sample trains. The study, its authors, and its journal are invented for this template. The finding is included because it is exactly the kind of headline a glanceable edition carries.",
      url: "https://example.com/daily-example-window-seat-study",
      publishedAt: "2026-12-05T09:00:00.000Z",
    },
  ],
};
