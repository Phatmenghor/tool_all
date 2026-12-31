import { notice } from "./notice";
/* Movie & Entertainment and Education Data Generators. Titles, people, schools and scores are invented; URLs use reserved example domains. */
import * as B from "../core/banks";
import { Opts } from "../../shared/opts";
import { DAY, isoDate } from "../core/fields";
import { makeRows, startRun, sel, text, type DgOption, type Run } from "../core/spec";
import { records, type Body, type RecCfg } from "./build";

const rr = (run: Run, i: number, label: string) => run.rng.fork(`${label}${i}`);
const n = (name: string, def: number, min = 1, max = 100000): DgOption => ({ name, type: "number", default: def, min, max });
const rec = (c: RecCfg): Body => records(c);
const tc = (ms: number, sep = ","): string => {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${sep}${String(ms % 1000).padStart(3, "0")}`;
};

const MOVIE = "movieId:seq(1),title:movieTitle,genre,year:year(1990;2026),runtime,rating:rating,mpaa,studio";
const LEGACY_SCHOOL_FIELDS = "schoolId:seq(1),school,city,province,address,phone,students:int(80;2500),principal:fullName";
const SCHOOL_FIELDS = LEGACY_SCHOOL_FIELDS.replace(",province,", ",province:state,");
const schoolRecords = rec({
  fields: SCHOOL_FIELDS,
  what: ["schools", "សាលារៀន"],
  related: ["university-data-generator", "teacher-data-generator", "classroom-data-generator"],
  name: "schools",
});

export const entertainmentTools: Record<string, Body> = {
  "movie-data-generator": rec({
    fields: MOVIE,
    what: ["movies", "ខ្សែភាពយន្ត"],
    related: ["movie-title-generator", "tv-series-data-generator", "streaming-catalog-generator"],
    name: "movies",
    post: (rows) => rows.map((r) => ({ ...r, posterUrl: `https://posters.example.test/${r.movieId}.jpg` })),
  }),
  "movie-title-generator": rec({
    fields: "title:movieTitle",
    what: ["movie titles", "ចំណងជើងខ្សែភាពយន្ត"],
    related: ["movie-data-generator", "random-title-generator", "tv-series-data-generator"],
    name: "movie-titles",
  }),
  "movie-description-generator": rec({
    fields: "title:movieTitle,description",
    what: ["movie descriptions", "ការពិពណ៌នាខ្សែភាពយន្ត"],
    related: ["movie-title-generator", "random-description-generator", "movie-data-generator"],
    name: "movie-descriptions",
  }),
  "movie-genre-generator": rec({
    fields: "genre",
    what: ["movie genres", "ប្រភេទខ្សែភាពយន្ត"],
    related: ["movie-category-generator", "movie-data-generator", "movie-rating-generator"],
    name: "genres",
  }),
  "movie-category-generator": rec({
    fields: "category:genre,audience:pick(kids;family;teen;adult)",
    what: ["movie categories", "ប្រភេទខ្សែភាពយន្ត"],
    related: ["movie-genre-generator", "movie-rating-generator", "streaming-catalog-generator"],
    name: "movie-categories",
  }),
  "movie-rating-generator": rec({
    fields: "title:movieTitle,rating,votes:int(10;500000),mpaa",
    what: ["movie ratings", "ការវាយតម្លៃខ្សែភាពយន្ត"],
    related: ["product-rating-generator", "movie-review-generator", "movie-data-generator"],
    name: "movie-ratings",
  }),
  "movie-review-generator": rec({
    fields: "reviewId:seq(1),title:movieTitle,reviewer:username,rating:int(1;10),comment:review,date:pastDate(300)",
    what: ["movie reviews", "ការពិនិត្យខ្សែភាពយន្ត"],
    related: ["random-review-generator", "product-review-generator", "movie-rating-generator"],
    name: "movie-reviews",
  }),
  "movie-release-date-generator": rec({
    fields: "title:movieTitle,release:date(-3650;365)",
    what: ["movie release dates", "កាលបរិច្ឆេទចេញផ្សាយខ្សែភាពយន្ត"],
    related: ["movie-data-generator", "random-date-generator", "future-date-generator"],
    name: "release-dates",
  }),
  "movie-duration-generator": rec({
    fields: "title:movieTitle,runtime",
    what: ["movie durations", "រយៈពេលខ្សែភាពយន្ត"],
    related: ["random-duration-generator", "movie-data-generator", "episode-data-generator"],
    name: "movie-durations",
    post: (rows) =>
      rows.map((r) => ({ title: r.title, minutes: r.runtime, hhmm: `${Math.floor(Number(r.runtime) / 60)}h ${Number(r.runtime) % 60}m` })),
  }),
  "movie-poster-url-generator": rec({
    fields: "title:movieTitle,poster:imageUrl",
    what: ["movie poster URLs", "URL ផូស្ទ័រខ្សែភាពយន្ត"],
    related: ["product-image-url-generator", "movie-trailer-test-url-generator", "random-image-url-generator"],
    name: "poster-urls",
    refs: ["rfc2606"],
  }),
  "movie-trailer-test-url-generator": rec({
    fields: "title:movieTitle,trailer:url",
    what: ["movie trailer test URLs", "URL វីដេអូផ្សព្វផ្សាយសាកល្បង"],
    related: ["movie-poster-url-generator", "test-video-file-generator", "random-url-generator"],
    name: "trailer-urls",
    refs: ["rfc2606"],
    post: (rows) => rows.map((r) => ({ title: r.title, trailerUrl: String(r.trailer).replace(/\/[^/]*$/, "/trailer.mp4") })),
  }),
  "movie-cast-generator": rec({
    fields: "title:movieTitle,lead:fullName,support:otherName,support2:otherName",
    what: ["movie casts", "ក្រុមតួសម្តែង"],
    related: ["actor-data-generator", "director-data-generator", "movie-data-generator"],
    name: "casts",
    post: (rows) =>
      rows.map((r) => ({
        title: r.title,
        cast: [
          { name: r.lead, role: "lead" },
          { name: r.support, role: "supporting" },
          { name: r.support2, role: "supporting" },
        ],
      })),
  }),
  "actor-data-generator": rec({
    fields: "actorId:seq(1),fullName,gender,dob,nationality,debutYear:year(1990;2024)",
    what: ["actors", "តារាសម្តែង"],
    related: ["director-data-generator", "movie-cast-generator", "fake-person-generator"],
    name: "actors",
    synthetic: true,
  }),
  "director-data-generator": rec({
    fields: "directorId:seq(1),fullName,nationality,films:int(1;25),awards:int(0;8)",
    what: ["directors", "អ្នកដឹកនាំ"],
    related: ["actor-data-generator", "movie-cast-generator", "production-company-generator"],
    name: "directors",
    synthetic: true,
  }),
  "production-company-generator": rec({
    fields: "studioId:seq(1),studio,country,founded:year(1950;2022),films:int(1;300)",
    what: ["production companies", "ក្រុមហ៊ុនផលិត"],
    related: ["movie-data-generator", "director-data-generator", "company-name-generator"],
    name: "studios",
  }),
  "tv-series-data-generator": rec({
    fields:
      "seriesId:seq(1),title:movieTitle,genre,startYear:year(2000;2026),seasons:int(1;12),status:pick(running;ended;cancelled),rating",
    what: ["TV series", "ស៊េរីទូរទស្សន៍"],
    related: ["season-data-generator", "episode-data-generator", "movie-data-generator"],
    name: "series",
  }),
  "season-data-generator": rec({
    fields: "title:movieTitle",
    what: ["TV seasons", "រដូវកាលទូរទស្សន៍"],
    related: ["tv-series-data-generator", "episode-data-generator", "streaming-catalog-generator"],
    name: "seasons",
    post: (rows, run) =>
      rows.flatMap((r, i) =>
        Array.from({ length: rr(run, i, "sn").int(1, 4) }, (_, k) => ({
          series: r.title,
          season: k + 1,
          episodes: rr(run, i * 10 + k, "ep").int(6, 24),
          premiere: isoDate(run.anchor - (4 - k) * 365 * DAY),
        })),
      ),
  }),
  "episode-data-generator": rec({
    fields: "series:movieTitle",
    count: 10,
    what: ["TV episodes", "វគ្គទូរទស្សន៍"],
    related: ["season-data-generator", "tv-series-data-generator", "subtitle-test-data-generator"],
    name: "episodes",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "epi");
        return {
          series: r.series,
          season: x.int(1, 4),
          episode: (i % 12) + 1,
          title: `The ${x.pick(B.MOVIE_A)} ${x.pick(B.MOVIE_B)}`,
          airDate: isoDate(run.anchor - x.int(0, 1500) * DAY),
          minutes: x.pick([22, 30, 42, 45, 55]),
        };
      }),
  }),
  "subtitle-test-data-generator": {
    options: [
      n("lines", 6, 1, 5000),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      sel("format", ["srt", "vtt"], "srt"),
      n("secondsPerLine", 3, 1, 30),
    ],
    samples: [
      { lines: 3, seed: "demo", format: "srt", secondsPerLine: 3 },
      { lines: 3, seed: "khmer", locale: "kh", format: "vtt", secondsPerLine: 4 },
    ],
    related: ["test-subtitle-file-generator", "episode-data-generator", "random-sentence-generator"],
    refs: ["random"],
    what: ["subtitle cues", "ជួរអត្ថបទរង"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "srt" });
      const lines = o.int("lines", 6, 1, 5000);
      const per = o.int("secondsPerLine", 3, 1, 30) * 1000;
      const cues = makeRows({ ...run, count: lines }, "t:sentence(6)");
      const vtt = run.format === "vtt";
      const body = cues
        .map(
          (c, i) =>
            `${vtt ? "" : `${i + 1}\n`}${tc(i * per + 500, vtt ? "." : ",")} --> ${tc((i + 1) * per - 200, vtt ? "." : ",")}\n${String(c.t)}`,
        )
        .join("\n\n");
      return text(
        vtt ? `WEBVTT\n\n${body}` : body,
        vtt ? "subtitles.vtt" : "subtitles.srt",
        { seed: run.seed, cues: lines },
        vtt ? "text/vtt" : "application/x-subrip",
      );
    },
  },
  "streaming-catalog-generator": rec({
    fields: "titleId:seq(1),title:movieTitle,genre,year:year(2000;2026),mpaa,runtime,rating,type:pick(movie;series;documentary)",
    count: 30,
    what: ["streaming catalogs", "កាតាឡុកសេវាផ្សាយ"],
    related: ["movie-data-generator", "watch-history-generator", "entertainment-dataset-generator"],
    name: "catalog",
  }),
  "watch-history-generator": rec({
    fields: "userId:int(1;500),title:movieTitle,watchedAt:datetime,device:pick(phone;tablet;tv;laptop)",
    count: 20,
    what: ["watch history", "ប្រវត្តិមើល"],
    related: ["watchlist-data-generator", "streaming-catalog-generator", "fake-user-generator"],
    name: "watch-history",
    post: (rows, run) =>
      rows.map((r, i) => ({ ...r, minutesWatched: rr(run, i, "wh").int(1, 180), completed: rr(run, i, "wc").bool(0.6) })),
  }),
  "watchlist-data-generator": rec({
    fields: "userId:int(1;500),title:movieTitle,addedOn:pastDate(200),priority:pick(low;normal;high)",
    count: 15,
    what: ["watchlists", "បញ្ជីតាមដាន"],
    related: ["watch-history-generator", "wishlist-data-generator", "streaming-catalog-generator"],
    name: "watchlists",
  }),
  "entertainment-dataset-generator": {
    options: [
      n("movies", 10, 1, 5000),
      n("users", 5, 1, 5000),
      n("views", 20, 0, 50000),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
    ],
    samples: [
      { movies: 4, users: 3, views: 6, seed: "demo" },
      { movies: 3, users: 2, views: 5, seed: "khmer", locale: "kh" },
    ],
    related: ["streaming-catalog-generator", "watch-history-generator", "multi-table-dataset-generator"],
    refs: ["faker"],
    what: ["a linked entertainment dataset", "សំណុំទិន្នន័យកម្សាន្តដែលភ្ជាប់គ្នា"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const movies = makeRows({ ...run, count: o.int("movies", 10, 1, 5000) }, MOVIE);
      const users = makeRows({ ...run, count: o.int("users", 5, 1, 5000), rng: run.rng.fork("u") }, "userId:seq(1),username,email");
      const views = Array.from({ length: o.int("views", 20, 0, 50000) }, (_, i) => {
        const x = run.rng.fork(`v${i}`);
        return {
          userId: x.int(1, users.length),
          movieId: x.int(1, movies.length),
          watchedOn: isoDate(run.anchor - x.int(0, 120) * DAY),
          minutes: x.int(5, 180),
        };
      });
      return text(
        JSON.stringify({ movies, users, views }, null, 2),
        "entertainment.json",
        { seed: run.seed, movies: movies.length, users: users.length, views: views.length },
        "application/json",
      );
    },
  },

  // ---- education
  "student-data-generator": rec({
    fields: "studentId,fullName,gender,dob:schoolDob,email,phone,address,grade:pick(7;8;9;10;11;12),guardian:otherName",
    what: ["students", "សិស្ស"],
    related: ["teacher-data-generator", "student-enrollment-generator", "school-data-generator"],
    name: "students",
    synthetic: true,
  }),
  "teacher-data-generator": rec({
    fields: "teacherId:seq(1),fullName,gender,email,phone,subject,yearsExperience:int(1;35),school",
    what: ["teachers", "គ្រូបង្រៀន"],
    related: ["student-data-generator", "subject-data-generator", "school-data-generator"],
    name: "teachers",
    synthetic: true,
  }),
  "school-data-generator": {
    ...schoolRecords,
    // Existing tool definitions and saved settings can supply the original default explicitly.
    run: (options, input) =>
      schoolRecords.run(options.raw.fields === LEGACY_SCHOOL_FIELDS ? new Opts({ ...options.raw, fields: SCHOOL_FIELDS }) : options, input),
  },
  "university-data-generator": rec({
    fields: "universityId:seq(1),university,city,country,founded:year(1900;2015),students:int(500;40000),faculty",
    what: ["universities", "សាកលវិទ្យាល័យ"],
    related: ["faculty-data-generator", "school-data-generator", "course-data-generator"],
    name: "universities",
  }),
  "faculty-data-generator": rec({
    fields: "facultyId:seq(1),faculty,university,dean:fullName,departments:int(2;12),staff:int(10;300)",
    what: ["faculties", "មហាវិទ្យាល័យ"],
    related: ["university-data-generator", "course-data-generator", "teacher-data-generator"],
    name: "faculties",
  }),
  "course-data-generator": rec({
    fields:
      "courseId:seq(1),title:subject,credits:int(1;6),teacher:fullName,capacity:int(15;200),level:pick(beginner;intermediate;advanced)",
    what: ["courses", "វគ្គសិក្សា"],
    related: ["subject-data-generator", "student-enrollment-generator", "timetable-generator"],
    name: "courses",
    post: (rows, run) =>
      rows.map((r, i) => ({ ...r, code: `${rr(run, i, "cc").chars(3, "ABCDEFGHJKLMNPQRSTUVWXYZ")}${rr(run, i, "cn").int(100, 499)}` })),
  }),
  "subject-data-generator": rec({
    fields: "subjectId:seq(1),subject,hoursPerWeek:int(1;8),compulsory:boolean",
    what: ["subjects", "មុខវិជ្ជា"],
    related: ["course-data-generator", "teacher-data-generator", "exam-data-generator"],
    name: "subjects",
  }),
  "classroom-data-generator": rec({
    fields: "roomId:seq(1),classroom,building:pick(A;B;C;Main;Science),capacity:int(15;120),projector:boolean,floor:int(1;5)",
    what: ["classrooms", "បន្ទប់រៀន"],
    related: ["timetable-generator", "school-data-generator", "course-data-generator"],
    name: "classrooms",
  }),
  "student-enrollment-generator": rec({
    fields:
      "enrollmentId:seq(1),studentId,courseId:int(1;200),term:pick(2026-S1;2026-S2;2025-S2),enrolledOn:pastDate(300),status:pick(enrolled;enrolled;dropped;completed)",
    what: ["student enrollments", "ការចុះឈ្មោះចូលរៀន"],
    related: ["student-data-generator", "course-data-generator", "student-attendance-generator"],
    name: "enrollments",
  }),
  "student-attendance-generator": rec({
    fields: "studentId,courseId:int(1;200),date:pastDate(60),status:pick(present;present;present;late;absent;excused)",
    count: 30,
    what: ["student attendance", "វត្តមានសិស្ស"],
    related: ["attendance-data-generator", "student-enrollment-generator", "classroom-data-generator"],
    name: "student-attendance",
  }),
  "exam-data-generator": rec({
    fields: "examId:seq(1),subject,date:futureDate(120),room:classroom,durationMinutes:pick(45;60;90;120;180),maxScore:pick(50;100)",
    what: ["exams", "ការប្រឡង"],
    related: ["exam-score-generator", "subject-data-generator", "timetable-generator"],
    name: "exams",
    post: (rows) => rows.map((r) => ({ ...r, durationMinutes: Number(r.durationMinutes), maxScore: Number(r.maxScore) })),
  }),
  "exam-score-generator": rec({
    fields: "studentId,examId:int(1;100),subject",
    count: 20,
    what: ["exam scores", "ពិន្ទុប្រឡង"],
    related: ["grade-generator", "gpa-test-data-generator", "exam-data-generator"],
    name: "exam-scores",
    post: (rows, run) =>
      rows.map((r, i) => {
        const s = Math.max(0, Math.min(100, Math.round(60 + rr(run, i, "es").normal() * 15)));
        return { ...r, score: s, maxScore: 100, passed: s >= 50 };
      }),
  }),
  "grade-generator": rec({
    fields: "studentId,subject",
    count: 15,
    what: ["letter grades", "ពិន្ទុអក្សរ"],
    related: ["exam-score-generator", "gpa-test-data-generator", "student-data-generator"],
    name: "grades",
    post: (rows, run) =>
      rows.map((r, i) => {
        const s = Math.max(0, Math.min(100, Math.round(65 + rr(run, i, "g").normal() * 15)));
        return { ...r, score: s, grade: s >= 90 ? "A" : s >= 80 ? "B" : s >= 70 ? "C" : s >= 60 ? "D" : s >= 50 ? "E" : "F" };
      }),
  }),
  "gpa-test-data-generator": rec({
    fields: "studentId,fullName,gpa,credits:int(12;140)",
    what: ["GPA test data", "ទិន្នន័យសាកល្បង GPA"],
    related: ["grade-generator", "exam-score-generator", "student-data-generator"],
    name: "gpa",
    post: (rows) => rows.map((r) => ({ ...r, standing: Number(r.gpa) >= 3.5 ? "honors" : Number(r.gpa) >= 2 ? "good" : "probation" })),
  }),
  "assignment-data-generator": rec({
    fields:
      "assignmentId:seq(1),title,subject,assigned:pastDate(60),due:futureDate(30),maxPoints:pick(10;20;50;100),status:pick(open;submitted;graded;late)",
    what: ["assignments", "កិច្ចការ"],
    related: ["exam-data-generator", "course-data-generator", "student-enrollment-generator"],
    name: "assignments",
    post: (rows) => rows.map((r) => ({ ...r, maxPoints: Number(r.maxPoints) })),
  }),
  "timetable-generator": rec({
    fields: "subject,teacher:fullName,room:classroom",
    count: 12,
    what: ["class timetables", "កាលវិភាគថ្នាក់រៀន"],
    related: ["classroom-data-generator", "course-data-generator", "random-schedule-generator"],
    name: "timetable",
    post: (rows, run) =>
      rows.map((r, i) => {
        const slot = i % 6;
        const start = 7 * 60 + slot * 60 + (slot > 3 ? 60 : 0);
        const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
        return {
          day: run.loc === "kh" ? B.DAYS_KH[Math.floor(i / 6) % 5] : B.DAYS[Math.floor(i / 6) % 5],
          start: hm(start),
          end: hm(start + 50),
          ...r,
        };
      }),
  }),
  "academic-calendar-generator": {
    options: [n("year", 2026, 1990, 2100), sel("locale", ["en", "kh"], "en"), sel("format", ["json", "csv", "markdown"], "json")],
    samples: [
      { year: 2026, locale: "en", format: "json" },
      { year: 2027, locale: "kh", format: "csv" },
    ],
    related: ["random-calendar-event-generator", "timetable-generator", "exam-data-generator"],
    refs: ["iso8601"],
    what: ["academic calendars", "ប្រតិទិនសិក្សា"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const y = o.int("year", 2026, 1990, 2100);
      const kh = (run.loc as string) === "kh";
      const ev: [string, string, string, string][] = [
        ["Term 1 begins", "ចាប់ផ្តើមឆមាសទី១", `${y}-01-12`, `${y}-01-12`],
        ["Khmer New Year break", "ឈប់សម្រាកបុណ្យចូលឆ្នាំខ្មែរ", `${y}-04-13`, `${y}-04-16`],
        ["Mid-year exams", "ប្រឡងពាក់កណ្តាលឆ្នាំ", `${y}-05-18`, `${y}-05-29`],
        ["Term 2 begins", "ចាប់ផ្តើមឆមាសទី២", `${y}-07-06`, `${y}-07-06`],
        ["Pchum Ben break", "ឈប់សម្រាកបុណ្យភ្ជុំបិណ្ឌ", `${y}-10-10`, `${y}-10-12`],
        ["Final exams", "ប្រឡងចុងឆ្នាំ", `${y}-11-16`, `${y}-11-27`],
        ["Year ends", "បញ្ចប់ឆ្នាំសិក្សា", `${y}-12-18`, `${y}-12-18`],
      ];
      const rows = ev.map(([en, k, s, e]) => ({
        event: kh ? k : en,
        start: s,
        end: e,
        note: notice("Indicative dates for testing only", "កាលបរិច្ឆេទប្រហាក់ប្រហែលសម្រាប់តែការសាកល្បង"),
      }));
      if (run.format === "csv")
        return text(
          "event,start,end,note\n" + rows.map((r) => `${r.event},${r.start},${r.end},${r.note}`).join("\n"),
          "academic-calendar.csv",
          { year: y },
          "text/csv",
        );
      if (run.format === "markdown")
        return text(
          ["| event | start | end |", "| --- | --- | --- |", ...rows.map((r) => `| ${r.event} | ${r.start} | ${r.end} |`)].join("\n"),
          "academic-calendar.md",
          { year: y },
          "text/markdown",
        );
      return text(JSON.stringify(rows, null, 2), "academic-calendar.json", { year: y }, "application/json");
    },
  },
  "education-dataset-generator": {
    options: [
      n("students", 10, 1, 5000),
      n("courses", 5, 1, 500),
      n("enrollmentsPerStudent", 2, 0, 10),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
    ],
    samples: [
      { students: 4, courses: 3, enrollmentsPerStudent: 2, seed: "demo" },
      { students: 3, courses: 2, enrollmentsPerStudent: 2, seed: "khmer", locale: "kh" },
    ],
    related: ["student-data-generator", "course-data-generator", "multi-table-dataset-generator"],
    refs: ["faker"],
    synthetic: true,
    what: ["a linked education dataset", "សំណុំទិន្នន័យអប់រំដែលភ្ជាប់គ្នា"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const students = makeRows({ ...run, count: o.int("students", 10, 1, 5000) }, "studentId,fullName,gender,dob:studentDob,email");
      const courses = makeRows(
        { ...run, count: o.int("courses", 5, 1, 500), rng: run.rng.fork("c") },
        "courseId:seq(1),title:subject,credits:int(1;6),teacher:fullName",
      );
      const enrollments: Record<string, unknown>[] = [];
      students.forEach((s, si) => {
        const x = run.rng.fork(`e${si}`);
        const picks = x
          .shuffle(courses.map((c) => c.courseId))
          .slice(0, Math.min(courses.length, o.int("enrollmentsPerStudent", 2, 0, 10)));
        for (const c of picks)
          enrollments.push({ studentId: s.studentId, courseId: c, score: Math.max(0, Math.min(100, Math.round(65 + x.normal() * 15))) });
      });
      return text(
        JSON.stringify({ students, courses, enrollments }, null, 2),
        "education.json",
        { seed: run.seed, students: students.length, courses: courses.length, enrollments: enrollments.length },
        "application/json",
      );
    },
  },
};
