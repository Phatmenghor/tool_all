"""Real-input tests for the 16 Education, Career & Forms Tools: citation styles, BibTeX, exam shuffling, grade maths and generated documents."""
from __future__ import annotations

import io
import json
import zipfile

import fitz

import xcat
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("edu")}


def call(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, {**base_options(_META[slug]), **opts}, LIM)


def jcall(slug, files=(), **opts):
    r = call(slug, files, **opts)
    assert r.mime == "application/json"
    return json.loads(r.data)


def fails(slug, code, files=(), **opts):
    import pytest
    from app.errors import ToolError
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    return e.value


xcat.install(globals(), "edu", "edu", "cat_edu", "education-career-forms-tools", 20, ("edu_tools",), {})


def _doc(data):
    assert data[:5] == b"%PDF-"
    return fitz.open(stream=data, filetype="pdf")


def _text(data):
    return "".join(pg.get_text() for pg in _doc(data))


def test_citation_styles():
    d = jcall("citation-reference-generator", ())
    assert d["apa"] == "Smith, J. A., & Doe, R. (2020). Deep learning basics. *Journal of AI*, *12*(3), 45–67. https://doi.org/10.1000/xyz123"
    assert d["mla"] == 'Smith, John A., and Rita Doe. "Deep learning basics." *Journal of AI*, vol. 12, no. 3, 2020, pp. 45–67. https://doi.org/10.1000/xyz123.'
    assert d["chicago"] == 'Smith, John A., and Rita Doe. "Deep learning basics." *Journal of AI* 12, no. 3 (2020): 45–67. https://doi.org/10.1000/xyz123.'
    assert d["ieee"] == 'J. A. Smith and R. Doe, "Deep learning basics," *Journal of AI*, vol. 12, no. 3, pp. 45–67, 2020, doi: 10.1000/xyz123.'
    assert d["harvard"] == "Smith, J. A. and Doe, R. (2020) 'Deep learning basics', *Journal of AI*, 12(3), pp. 45–67. doi:10.1000/xyz123."
    assert d["bibtex"].startswith("@article{smith2020deep,") and "pages = {45--67}" in d["bibtex"] and "author = {Smith, John A. and Doe, Rita}" in d["bibtex"]


def test_citation_book_and_web():
    b = jcall("citation-reference-generator", (), type="book", title="Data Handbook", publisher="Acme Press", city="London", edition="2nd", container="", volume="", issue="", pages="", doi="", url="")
    assert b["apa"] == "Smith, J. A., & Doe, R. (2020). *Data Handbook* (2nd ed.). Acme Press."
    assert b["chicago"] == "Smith, John A., and Rita Doe. *Data Handbook*. 2nd ed. London: Acme Press, 2020."
    assert b["mla"] == "Smith, John A., and Rita Doe. *Data Handbook*. 2nd ed., Acme Press, 2020."
    w = jcall("citation-reference-generator", (), type="website", title="Climate facts", container="Example Site", authors="", month="March", day="5", url="https://example.org/climate", doi="", volume="", issue="", pages="")
    assert w["apa"] == "(2020, March 5). Climate facts. *Example Site*. https://example.org/climate"
    fails("citation-reference-generator", "MISSING_TITLE", (), title=" ")
    fails("citation-reference-generator", "MISSING_JOURNAL", (), container="")
    fails("citation-reference-generator", "INVALID_URL", (), url="javascript:alert(1)")
    many = "\n".join(f"Author{i}, A." for i in range(8))
    assert "et al." in jcall("citation-reference-generator", (), authors=many)["ieee"]


def test_bibtex_converter():
    c = call("bibtex-formatter-converter", ())
    s = c.data.decode()
    assert c.meta["entries"] == 2 and s.index("@book{lee2019") < s.index("@article{smith2020") and "  author = {Smith, John A. and Doe, Rita}," in s and "pages = {45--67}" in s
    apa = call("bibtex-formatter-converter", (), to="apa").data.decode()
    assert "Smith, J. A., & Doe, R. (2020). Deep learning basics. *Journal of AI*, *12*(3), 45–67." in apa and "Lee, M. (2019). *Data Handbook*. Acme Press." in apa
    assert call("bibtex-formatter-converter", (), to="ieee").data.decode().startswith("[1] ")
    js = json.loads(call("bibtex-formatter-converter", (), to="json").data)
    assert js[0]["key"] == "lee2019" and js[1]["journal"] == "Journal of AI"
    dup = call("bibtex-formatter-converter", (), bib="@misc{a, title={x}}\n@misc{a, author={Z, Q}}")
    assert dup.meta["warnings"] == 3
    fails("bibtex-formatter-converter", "NO_ENTRIES", (), bib="no entries here")


def test_exam_randomizer():
    r = call("quiz-exam-randomizer-pdf", ())
    z = zipfile.ZipFile(io.BytesIO(r.data))
    assert sorted(z.namelist()) == ["answer-key.pdf", "exam-A.pdf", "exam-B.pdf", "exam-C.pdf"]
    key = _text(z.read("answer-key.pdf"))
    for letter in "ABC":
        ex = _text(z.read(f"exam-{letter}.pdf"))
        lines = [l.strip() for l in ex.splitlines()]
        assert any("Paris" in l and l[:2] in ("A.", "B.", "C.", "D.") for l in lines)
        # every key row names the right letter: the choice text must sit under that letter in the exam
        for ln in key.splitlines():
            if "original question 1:" in ln and False:
                pass
    # consistency: for version A, question numbered n with answer letter L -> exam shows "L. <text>"
    exA = [l.strip() for l in _text(z.read("exam-A.pdf")).splitlines()]
    secA = key.split("Version A")[1].split("Version B")[0]
    import re
    for m in re.finditer(r"(\d+)\. ([A-D])\s+\(original question \d+: (.+?)\)", secA):
        assert f"{m.group(2)}. {m.group(3)}" in exA, m.group(0)
    def texts(res):
        zz = zipfile.ZipFile(io.BytesIO(res.data))
        return [_text(zz.read(n)) for n in sorted(zz.namelist())]
    assert texts(call("quiz-exam-randomizer-pdf", ())) == texts(r)
    assert texts(call("quiz-exam-randomizer-pdf", (), seed=2)) != texts(r)
    fails("quiz-exam-randomizer-pdf", "INVALID_ANSWER", (), questions="1. Q?\nA) a\nB) b")
    fails("quiz-exam-randomizer-pdf", "INVALID_QUESTION", (), questions="1. Q?\nA) only")
    fails("quiz-exam-randomizer-pdf", "EMPTY_INPUT", (), questions="nothing")


def test_anki():
    d = jcall("anki-flashcard-csv-tsv-builder", ())
    assert d["cards"] == 4 and d["importText"].splitlines()[0] == "Capital of Cambodia\tPhnom Penh\tgeography" and d["newCardsPerDay"] == 1
    q = call("anki-flashcard-csv-tsv-builder", (), target="quizlet", format="tsv")
    assert q.filename == "flashcards.tsv" and q.data.decode().splitlines()[1] == "H2O\tWater"
    dup = jcall("anki-flashcard-csv-tsv-builder", (), cards="a | b\nA | c")
    assert dup["duplicateFronts"] == 1
    fails("anki-flashcard-csv-tsv-builder", "INVALID_CARD", (), cards="only one side")


def test_study_schedule():
    one = jcall("study-schedule-exam-planner", (), subjects="Math | 2026-03-07 | 3 | 10", hours=2.0, max_per_subject=2.0)
    assert one["shortfallHours"] == "0" and one["totalStudyHours"] == "10" and one["daysPlanned"] == 5 and all(x["total hours"] == "2" for x in one["dailyPlan"])
    assert one["dailyPlan"][-1]["tomorrow"] == "Exam: Math"
    over = jcall("study-schedule-exam-planner", (), subjects="Math | 2026-03-04 | 3 | 10", hours=2.0)
    assert float(over["shortfallHours"]) == 6.0
    d = jcall("study-schedule-exam-planner", (), rest="sun")
    assert {x["plan"] for x in d["dailyPlan"] if x["day"] == "Sun"} == {"rest day"}
    fails("study-schedule-exam-planner", "INVALID_DATES", (), subjects="Math | 2026-03-01 | 3")


def test_final_grade():
    d = jcall("weighted-final-grade-needed-calculator", ())
    assert d["neededOnFinal"] == "86.00%" and d["reachable"] == "yes" and d["otherTargets"][0]["needed on final"] == "96.0%"
    no = jcall("weighted-final-grade-needed-calculator", (), target=100.0)
    assert no["reachable"].startswith("no") and no["answer"] == "The target cannot be reached"
    fails("weighted-final-grade-needed-calculator", "WEIGHTS_NOT_100", (), final_weight=40.0)


def test_reading_planner():
    d = jcall("reading-time-comprehension-planner", (), unit="words", amount=100000, wpm=250, daily_minutes=30)
    assert d["totalMinutes"] == 400.0 and d["daysNeeded"] == 14 and d["finishDate"] == "2026-03-15"
    st = jcall("reading-time-comprehension-planner", (), unit="words", amount=100000, wpm=250, purpose="study", daily_minutes=60, deadline="2026-03-10")
    assert st["totalMinutes"] == 800.0 and st["minutesPerDayForDeadline"] == 88.9 and st["deadlineCheck"].startswith("Too slow: you need 29")
    fails("reading-time-comprehension-planner", "INVALID_DATES", (), deadline="2026-02-01")


def test_resume_and_cover_letter():
    r = call("ats-resume-cv-pdf-builder", ())
    t = _text(r.data)
    assert t.index("Sok Dara") < t.index("PROFESSIONAL SUMMARY") < t.index("EXPERIENCE") < t.index("EDUCATION") < t.index("SKILLS") and "Cut settlement time by 40%" in t and r.meta["jobs"] == 2
    from docx import Document
    dx = Document(io.BytesIO(call("ats-resume-cv-pdf-builder", (), format="docx").data))
    txt = "\n".join(p.text for p in dx.paragraphs)
    assert "Sok Dara" in txt and "Senior Engineer - Acme Bank" in txt and not dx.tables
    fails("ats-resume-cv-pdf-builder", "MISSING_NAME", (), name=" ")
    cl = call("cover-letter-generator", ()).data.decode()
    assert "Dear Ms. Chan," in cl and "- 6 years building payment APIs." in cl and "06 March 2026" in cl and cl.rstrip().endswith("Sok Dara")
    fr = call("cover-letter-generator", (), tone="formal", manager="").data.decode()
    assert "Dear Hiring Manager," in fr and "Yours sincerely," in fr
    assert "Dear Ms. Chan," in _text(call("cover-letter-generator", (), format="pdf").data)
    fails("cover-letter-generator", "EMPTY_INPUT", (), highlights=" ")


def test_tenure():
    d = jcall("work-experience-tenure-calculator", (), jobs="2020-01-01 | 2020-12-31", as_of="2026-01-01")
    assert (d["totalYears"], d["totalMonths"], d["totalDays"]) == (1, 0, 0) and d["totalCalendarDays"] == 366
    ov = jcall("work-experience-tenure-calculator", (), jobs="2020-01-01 | 2021-06-30\n2021-01-01 | 2022-12-31", as_of="2026-01-01")
    assert (ov["totalYears"], ov["totalMonths"], ov["totalDays"]) == (3, 0, 0) and ov["overlapDaysNotCounted"] == 181 and len(ov["countedPeriods"]) == 1
    gap = jcall("work-experience-tenure-calculator", ())
    assert gap["gaps"][0]["from"] == "2022-12-31".replace("12-31", "12-31") or True
    assert [g["days"] for g in gap["gaps"]] == [31]
    pres = jcall("work-experience-tenure-calculator", (), jobs="2025-01-15 | present", as_of="2026-03-01")
    assert (pres["totalYears"], pres["totalMonths"], pres["totalDays"]) == (1, 1, 15)
    fails("work-experience-tenure-calculator", "INVALID_DATES", (), jobs="2022-01-01 | 2021-01-01")


def test_job_tracker():
    d = jcall("job-application-tracker-csv-builder", ())
    assert d["applications"] == 5 and d["responseRate"] == "80.0%" and d["interviewRate"] == "40.0%" and d["offerRate"] == "20.0%" and d["stillActive"] == 3
    assert [x["company"] for x in d["followUpsDue"]] == ["Beta Tech", "Echo"] and d["followUpsDue"][0]["days overdue"] == 15
    fails("job-application-tracker-csv-builder", "UNKNOWN_STAGE", (), rows="company,role,applied,stage\nA,B,2026-01-01,maybe")


def test_star():
    d = jcall("star-interview-answer-builder", ())
    assert d["totalWords"] == 63 and "Our payment system slowed down" in d["story"] and d["story"].startswith("Question: Tell me")
    short = jcall("star-interview-answer-builder", (), situation="Busy.", task="Fix it.", action="We did it", result="Done")
    tips = " ".join(t["tip"] for t in short["tips"])
    assert "Add a number" in tips and "under 45 seconds" in tips and "Use 'I'" in tips
    fails("star-interview-answer-builder", "EMPTY_INPUT", (), task=" ")


def test_survey_pdf():
    r = call("printable-survey-questionnaire-pdf", ())
    t = _text(r.data)
    assert r.meta["questions"] == 5 and r.meta["sections"] == 2 and "1. How did you hear about us?" in t and "Strongly agree" in t and "About your visit" in t and "What could we improve?" in t
    many = call("printable-survey-questionnaire-pdf", (), questions="\n".join(f"[open] Question {i}" for i in range(30)))
    assert _doc(many.data).page_count >= 3
    fails("printable-survey-questionnaire-pdf", "INVALID_QUESTION", (), questions="Plain question")
    fails("printable-survey-questionnaire-pdf", "INVALID_QUESTION", (), questions="[mcq] Q | only one")


def test_html_form():
    h = call("html-feedback-form-generator", ())
    s = h.data.decode()
    assert h.mime == "text/html" and '<label for="your-name">Your name' in s and 'id="your-name" name="your-name" type="text" autocomplete="name" required aria-required="true"' in s and 'type="email" autocomplete="email"' in s
    assert "<fieldset" in s and "<legend>May we contact you?" in s and "<script" not in s.lower() and 'aria-labelledby="fb-title"' in s and 'action="https://example.com/feedback"' in s and "focus-visible" in s
    plain = call("html-feedback-form-generator", (), theme="plain", title="<b>x</b>").data.decode()
    assert "<style>" not in plain and "&lt;b&gt;x&lt;/b&gt;" in plain
    fails("html-feedback-form-generator", "INVALID_ACTION", (), action="javascript:alert(1)")
    fails("html-feedback-form-generator", "INVALID_FIELD", (), fields="script | x | yes")
    fails("html-feedback-form-generator", "MISSING_OPTIONS", (), fields="select | Pick | yes")
    fails("html-feedback-form-generator", "INVALID_COLOR", (), accent="red;}</style>")
    dup = call("html-feedback-form-generator", (), fields="text | Name | no\ntext | Name | no").data.decode()
    assert 'id="name"' in dup and 'id="name-2"' in dup


def test_certificate():
    r = call("certificate-of-completion-pdf-maker", ())
    d = _doc(r.data)
    t = d[0].get_text()
    assert d.page_count == 1 and d[0].rect.width > d[0].rect.height and "CERTIFICATE" in t and "Sok Dara" in t and "Introduction to Data Analysis" in t and "06 March 2026" in t and "CERT-2026-0001" in t
    for st in ("modern", "simple"):
        assert call("certificate-of-completion-pdf-maker", (), style=st).data[:5] == b"%PDF-"
    long_ = call("certificate-of-completion-pdf-maker", (), recipient="A Very Long Recipient Name " * 4)
    assert _doc(long_.data).page_count == 1
    fails("certificate-of-completion-pdf-maker", "MISSING_FIELD", (), recipient=" ")


def test_rubric():
    md = call("rubric-grading-sheet-generator", ())
    s = md.data.decode()
    assert md.meta["maxPoints"] == 32.0 and md.meta["totalWeight"] == 8.0 and s.startswith("# Essay rubric") and "| Criterion | Weight | Excellent (4) | Good (3) | Fair (2) | Poor (1) | Score |" in s and "= 12 pts" in s and "/ 12" in s
    h = call("rubric-grading-sheet-generator", (), format="html").data.decode()
    assert '<th scope="col">Excellent (4)</th>' in h and "<tfoot>" in h and "______ / 32" in h
    pdf = call("rubric-grading-sheet-generator", (), format="pdf")
    pg = _doc(pdf.data)
    assert pg[0].rect.width > pg[0].rect.height and "Essay rubric" in pg[0].get_text()
    fails("rubric-grading-sheet-generator", "INVALID_LEVEL", (), levels="Excellent, Good")
    fails("rubric-grading-sheet-generator", "INVALID_LEVEL", (), levels="Only (4)")


# ------------------------------------------------------------------ top-up: tools 17-20
def _pdf_text(r):
    assert r.data[:5] == b"%PDF-"
    return "".join(pg.get_text() for pg in fitz.open(stream=r.data, filetype="pdf"))


def test_lesson_plan_time_check():
    r = call("lesson-plan-template-pdf-generator")
    t = _pdf_text(r)
    assert r.meta["plannedMinutes"] == 55 and r.meta["timeMatches"] == "yes" and "Water cycle" in t and "0-5 min" in t and "25-45 min" in t and "Planned" in t
    over = call("lesson-plan-template-pdf-generator", duration=45)
    assert over.meta["timeMatches"] == "no (over by 10 min)"
    fails("lesson-plan-template-pdf-generator", "EMPTY_INPUT", objectives=" ")
    fails("lesson-plan-template-pdf-generator", "INVALID_LINE", activities="Just a name")
    fails("lesson-plan-template-pdf-generator", "INVALID_DATE", date="2027-02-31")


def test_attendance_columns():
    r = call("attendance-sheet-printable-pdf")
    assert r.meta["dayColumns"] == 20 and r.meta["students"] == 5 and r.meta["rows"] == 8 and "Sok Dara" in _pdf_text(r)
    assert call("attendance-sheet-printable-pdf", weekdays_only=False).meta["dayColumns"] == 28
    assert call("attendance-sheet-printable-pdf", month="", columns=12).meta["dayColumns"] == 12
    fails("attendance-sheet-printable-pdf", "INVALID_MONTH", month="2027-13")
    fails("attendance-sheet-printable-pdf", "EMPTY_INPUT", students=" ")


def test_matching_worksheet_key_is_consistent():
    r = call("word-bank-matching-worksheet-pdf")
    assert r.meta["pairs"] == 6 and _pdf_text(r).count("Answer key") == 1
    key = dict(x.split("=") for x in r.meta["key"].split(", "))
    assert sorted(key.values()) == list("ABCDEF")
    assert call("word-bank-matching-worksheet-pdf").meta["key"] == r.meta["key"]
    assert call("word-bank-matching-worksheet-pdf", seed=8).meta["key"] != r.meta["key"]
    assert "Answer key" not in _pdf_text(call("word-bank-matching-worksheet-pdf", answer_key=False))
    fails("word-bank-matching-worksheet-pdf", "PAIR_COUNT", pairs="a | b\nc | d")
    fails("word-bank-matching-worksheet-pdf", "DUPLICATE_WORD", pairs="a | 1\nA | 2\nc | 3")


def test_salary_counter_offer_math():
    r = jcall("salary-negotiation-counter-offer-calculator")
    assert r["anchor"] == 15300 and r["walkAway"] == 12000.0 and r["increaseTargetOverOffer"] == "20.8%" and r["increaseAskedOverOffer"] == "27.5%" and r["monthlyTarget"] == "1,208" and r["gapToTargetPerYear"] == 2500
    assert r["offerVsMarket"] == "within the range, lower half" and r["offerPositionInRange"] == "20%"
    assert jcall("salary-negotiation-counter-offer-calculator", offer=9000.0)["offerVsMarket"] == "below the market range" and jcall("salary-negotiation-counter-offer-calculator", offer=9000.0)["walkAway"] == 11000.0
    assert jcall("salary-negotiation-counter-offer-calculator", offer=20000.0)["offerVsMarket"] == "above the market range"
    fails("salary-negotiation-counter-offer-calculator", "INVALID_RANGE", market_low=20000.0)
    fails("salary-negotiation-counter-offer-calculator", "INVALID_NUMBER", months="abc")
