Claude Code prompt: assessments (multiple-choice, auto-marked)

Design canvas: https://claude.ai/artifact/ELa49qpxKWyT5GqQCfPjuo, row "Assessments (multiple choice)" (New assessment with four ways to add questions, student taking it one question per page, teacher results one question per page, past paper with an answer sheet). Match it with the app's existing tokens; the learner side uses the teacher's colour.

Build after the chat's Step 0 (student sign-ins) is agreed, because students take assessments as themselves.

Build assessments in Vikidemy Teachers.

Marking rules

Every question is multiple choice with options A to D (allow 2 to 5 options) and exactly one right answer, which the teacher ticks.
When the student submits, each answer is compared with the teacher's: right = 1 mark (or the question's marks), wrong or blank = 0. No negative marking. Score = marks earned out of the total.
Mark on the server, never in the browser. The answer key is never sent to the student's browser before the answers are released.
If the teacher changes an answer after students have submitted, re-mark every submission automatically. Students and parents see "Score updated" with the date.
The teacher chooses when students see the right answers: "Straight after they submit" or "When I release them". Students always see their score straight away.
Optional time limit. When it runs out, submit what they've answered. Keep the timer on the server (start time saved), so refreshing the page doesn't reset it.
One attempt per student per assessment. A teacher can allow a retake from the results page.
Parents can see the score and, once released, the answers. They can't take the assessment.

1. Teacher: /assessments and /assessments/new

Sidebar item "Assessments" after Assignments. The list shows each assessment with who it's for, how many have submitted and the average score.
New assessment, step 1: "How do you want to add questions?" with four choices. The first three end up as typed questions, which students see one question per page. The fourth is for scanned or photographed papers, which students answer on an answer sheet beside the PDF.
Type questions: a builder. Each question has text, an optional picture, 2 to 5 options, a tick for the right answer, marks (default 1) and an optional explanation shown when answers are released. Add, reorder and remove questions.
Paste or upload: paste text, or upload a Word (.docx), Excel (.xlsx) or CSV file, in this layout:
1. Question text
A. option
B. option
C. option
D. option
Answer: B

Read it into the builder (step 1), so it becomes the same kind of typed question and students see it in the normal one-question-per-page layout. Show "We found N questions" and flag any without an answer or with fewer than 2 options, so the teacher fixes them before sending. For Excel/CSV use columns: question, A, B, C, D, answer. Offer a downloadable template for each.

Upload a PDF: upload a PDF (up to 20 MB) typed on a computer. Read its text layer (for example with pdf.js or pdf-parse) and pull the numbered questions and their A to D options into the builder as typed questions. Show "We found N questions." PDFs rarely include the answers, so flag every question without one: "The PDF doesn't say which answers are right, so tick the right answer for each one before you send." Then open the builder so the teacher checks each question and ticks the answers. A PDF with no text layer (a scan or photo) can't be read: "We couldn't read questions from this PDF. It may be a scan or a photo. Type the questions, or upload the Word file it came from." Under the upload button: "The PDF must be typed on a computer, for example in Word and saved as PDF. Scanned or photographed pages can't be read yet."
Past paper + answer sheet: for a scanned or photographed paper that can't be read. Upload the PDF (up to 20 MB) as it is, enter the number of questions, then tap the right letter for each question in an answer-key grid (A to D per number). The teacher can't send until every number has an answer.
Settings panel: title, for (one or several of the teacher's students), use as (Baseline / Practice / Test), time limit (none, 10, 20, 30, 45 minutes, 1 hour, 2 hours), show the right answers (straight after / when I release), and the note "They always see their score. Wrong or blank answers get 0; nothing is taken away."
The button reads "Send to <name>" or "Send to 3 students".
Can't send until every question has a right answer.

2. Student: /learn/assessments/[id]

One question per page, laid out like the teacher's builder: "Question N", the question in large text (24 px), and each option on its own line as a big button (at least 60 px tall, 19 px text) with its letter. The student taps an option to choose it (highlighted in the teacher's colour) and can change it until they submit. It must be easy for young children to read.
At the bottom: Previous on the left, "2/5" (current question / total) in the middle, Next on the right. Previous is disabled on question 1. On the last question, Next becomes Submit.
The timer stays in the header.
If any are blank when they press Submit: "Submit your answers? You have N questions without an answer. Blank answers get 0, and you can't change your answers after you submit." with Go back and Submit.
After submitting, the header shows "Your score: 4 out of 5" and the student can page through the same questions with Previous / Next. The option they chose is green with "✓ Right" if correct, or red with "✗ Wrong" if not. A blank question says "You didn't choose an answer for this one."
If the teacher chose "When I release them", show the score at once, but hold the green and red until the teacher releases the answers: "<Teacher> will show you which ones you got right soon."
Past paper + answer sheet: the PDF on the left (page buttons and zoom), the answer sheet on the right with a row of A to D bubbles per question number, "<n> of N answered" and "Submit answers". The chosen bubble is in the teacher's colour. After submitting: "Your score: 7 out of 10", and each chosen bubble turns green if right or red if wrong (held back until release, as above). On a phone, the PDF on top and a sticky answer sheet at the bottom that expands.
Save answers as the student goes, so a dropped connection or refresh doesn't lose them.
Show assessments to do on the student's Home, and the score once submitted.

3. Teacher: results

Header: student, title, use (Baseline / Practice / Test), when they submitted, time taken, the score, and "Show <student> the answers" when answers are held back.
A row of numbered squares (1, 2, 3…), green for right and red for wrong, to jump to any question.
The same one-question-per-page layout as the student, with Previous · 2/5 · Next at the bottom. For each question:
If the student picked the right answer: that option is green with "✓ <Student>'s answer".
If they picked a wrong answer: their option is red with "✗ <Student>'s answer", and the right option is green with "✓ Right answer".
If they left it blank: the right option is green and "<Student> didn't choose an answer."
A "Right" or "Wrong" label next to "Question N".
"Change the right answer" on each question, which re-marks everyone who took it and shows "You changed the right answer to question N. <Student>'s score has been worked out again."
For a past paper with an answer sheet: the answer sheet instead of question cards. Each row shows the student's bubble in red if wrong with the right bubble in green, or in green if right, with "Change the right answer" per row.
For an assessment sent to several students: a summary per question (how many got it right) so the teacher can see what to reteach.
Add an "Assessments" section to the student page with their scores over time.

Emails

To the student (and the parent, if they've turned it on): new assessment, and answers released.
To the teacher: included in the 7 AM daily email ("2 assessments submitted").

Data

assessments (id, teacher_id, title, kind: questions | answer_sheet, use_as, time_limit_minutes, reveal: immediate | manual, pdf_path, question_count, created_at).
assessment_questions (id, assessment_id, position, text, image_path, options jsonb, correct_index, marks, explanation). For answer-sheet assessments, rows with only position and correct_index.
assessment_recipients (id, assessment_id, learner_id, started_at, submitted_at, answers jsonb, score, total, released_at, score_updated_at, retake_allowed).
RLS: students can read their questions but never correct_index or explanation before release (serve those through a server function). Parents read-only. Teachers only their own.

Tests

Marking: right, wrong and blank; marks per question; no negative marks.
Changing an answer re-marks every submission and sets score_updated_at.
The answer key isn't in any response to the student before release.
The timer submits at the limit and survives a refresh.
Paste import: the sample layout, a question with no answer (flagged), Excel/CSV columns.
A student can't take another student's assessment or submit twice.

Tell me what you built, anything you changed from this, and run the tests.



Claude Code prompt: assignments

Design canvas: https://claude.ai/artifact/ELa49qpxKWyT5GqQCfPjuo, row "Assignments" (teacher list with marking, New assignment, student assignments, hand in on a phone). Match it with the app's existing tokens. The learner side uses the teacher's chosen colour.

Build after the chat's Step 0 (student sign-ins) is agreed, because students hand in work as themselves. Adult learners can use it straight away.

Build assignments in Vikidemy Teachers.

Rules

A teacher sets an assignment for one or more of their students. Each student gets their own copy and hands in separately.
A student hands in a photo or PDF of their work, a typed answer, or both, depending on what the teacher allows.
Until the teacher starts marking, the student can add or swap files. Once it's marked, it's locked.
The teacher sends back a score (optional, out of a number they choose) and a comment.
The paying parent can see every assignment, what was handed in, the score and the comment, but can't hand in.
Scores and comments can't be deleted. A teacher can correct a score once it's sent; the student and parent see "Updated" with the date.

1. Teacher: /assignments

Sidebar item "Assignments" after Messages, with a badge for work waiting to be marked.
Header: "Assignments", the line "Set work, see what's handed in, and send back a score and comment. Parents can see it all.", and a "New assignment" button.
Left: tabs To mark, Not handed in, Marked, with counts. Each row: student avatar, title, "<student> · <due>", and a status chip (To mark, To mark · late, Not handed in, Marked 8/10).
Right: the selected assignment. The student and subject, title, due date, when it was handed in (and "a day late" if late), the teacher's instructions, the student's work (photo thumbnails that open full size, typed text, and their note), then "Mark it": score out of N, a comment, "<Student> and <parent> will see the score and your comment.", and "Send back to <first name>".
Not handed in: "<First name> hasn't handed this in yet. We'll remind them the day before it's due."
Add an "Assignments" section to the student page (/students/[learnerId]) listing that student's assignments, with a "Set an assignment" button that opens the form with them already chosen.

2. Teacher: /assignments/new

For: chips for each of the teacher's students (multi-select). "Pick one student or several. Each gets their own copy and hands in separately."
Title (required, up to 120 characters), instructions (required, up to 3,000), an optional worksheet (PDF or photo, up to 10 MB), due date and time in the teacher's time zone (required, in the future), score out of (optional; empty means comment only), and how they hand in: "A photo or PDF of their work" and/or "Typing their answer" (at least one).
Note: "<Student> gets an email and sees it on their Home page. Parents can see it too. We remind them the day before it's due."
A live preview on the right: "What <student> will see", in the teacher's colour.
The button reads "Set assignment", or "Set for 3 students" when several are chosen.

3. Student: /learn/assignments

Nav item "Assignments" between Classes and Messages.
Left: cards for each assignment with title, due date or handed-in date, and a chip (To do, Waiting for <teacher>, Marked 8/10).
Right: the selected one. Instructions, the teacher's worksheet, then "Your work": thumbnails, "Add a photo or PDF", an optional note for the teacher, "Until <teacher> marks it, you can add or swap photos.", and "Hand in". After handing in: "Handed in. <Teacher> will mark it and send it back to you." When marked: the score, the comment and the date.
On Home, show the next assignment due and any newly marked work.
The parent sees the same pages for the child chosen in the switcher, read-only, with no Hand in button.

4. Phone

Hand in screen with "Take a photo" (opens the camera with capture="environment"), "Choose a photo or PDF", up to 10 files, and a sticky "Hand in <n> photos" button. Tip: "Take one photo per page, in good light, with the whole page in view."
Shrink photos in the browser before upload (longest side 2,000 px, JPEG about 80% quality) so they upload quickly on mobile data.

Emails

To the student, and the parent if they've turned it on: new assignment; reminder the day before it's due if it's not handed in; marked and sent back.
To the teacher: one daily email at 7 AM listing work waiting to be marked (none if there's nothing), rather than one email per hand-in.

Data

assignments (id, teacher_id, title, instructions, worksheet_path, due_at, score_out_of nullable, allow_files, allow_text, created_at).
assignment_recipients (id, assignment_id, learner_id, status: set | handed_in | marked, handed_in_at, late boolean, text_answer, note, score, comment, marked_at, score_updated_at).
assignment_files (id, recipient_id, path, name, type, uploaded_at). Only addable while status is set or handed_in.
Files in a private Supabase Storage bucket with short-lived signed URLs, readable only by the teacher, the student, the paying parent and admin through a report. Check file type and size on the server.
RLS: teachers see only their own assignments; students only their own; parents read-only for their children.

Tests

A student can't see another student's assignment, and a parent can't hand in.
Files can't be added after marking; an over-size or wrong-type file is refused.
Late is set when handed in after due_at.
The reminder goes only to students who haven't handed in.
Several students in one assignment each get their own copy.

Tell me what you built, anything you changed from this, and run the tests.