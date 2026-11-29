# Japanese Vocabulary Quiz Web App

## 1. Objective

Build a responsive web app for practicing JLPT N4 Japanese vocabulary using multiple-choice quizzes.

The app must work with:
- An Excel `.xlsx` file, and
- A Google Sheets document.

The interface must be simple, content-focused, and usable on desktop and mobile devices.

## 2. Data Source and Workbook Structure

### 2.1 Required sheets

Use exactly the following sheet names:

| Sheet name | Display name | Included by default |
|---|---|---|
| `Danh từ` | Nouns | Yes |
| `Tính từ` | Adjectives | Yes |
| `Phó từ` | Adverbs | Yes |
| `Động từ` | Verbs | Yes |
| `Danh động từ` | Noun/verb compounds | Yes |
| `Ví dụ` | Examples | No |

Keep **Động từ** and **Danh động từ** as separate categories. Do not merge or rename them. Do not include `Ví dụ` in the default “All” category.

### 2.2 Required row and column structure

Each of the five vocabulary sheets must contain eight columns and no header row. Start reading at row 1:

| Column | Data |
|---|---|
| A | Main Japanese vocabulary |
| B | Main Vietnamese meaning |
| C | Distractor Japanese vocabulary 1 |
| D | Vietnamese meaning for C |
| E | Distractor Japanese vocabulary 2 |
| F | Vietnamese meaning for E |
| G | Distractor Japanese vocabulary 3 |
| H | Vietnamese meaning for G |

Each non-empty row is one quiz question. Preserve Japanese text exactly, including furigana, punctuation, parentheses, special characters, and meaningful whitespace.

Example:

| A | B | C | D | E | F | G | H |
|---|---|---|---|---|---|---|---|
| 気分 | tâm trạng, tinh thần | 運動会 | đại hội thể thao | 姿 | bóng dáng | フリーマーケット | chợ đồ cũ |

### 2.3 Reading rules

- Do not treat the first row as a header.
- Remove completely empty rows.
- Do not change or infer the column structure.
- Do not change the relationship between Japanese and Vietnamese values.
- Validate every row before adding it to the quiz:
  - A and B are required.
  - C and D must be valid as a pair.
  - E and F must be valid as a pair.
  - G and H must be valid as a pair.
- Reject or clearly report sheets/rows that do not provide a valid eight-column structure.
- Do not fabricate vocabulary or meanings.
- Do not add data from `Ví dụ` or another row/sheet to complete an invalid row.

## 3. Main Screen

### 3.1 Data connection

Provide:
- A Google Sheets URL field.
- A `.xlsx` file upload option.
- A connection/load action.
- A visible connection status.
- Loaded vocabulary counts for each of the five vocabulary sheets.
- Persistent storage of the last successfully used Google Sheets URL.

The app must handle:
- Invalid URLs or file formats.
- Missing access permissions.
- Missing sheet names.
- Invalid or incomplete data structures.

Do not require re-entering a saved Google Sheets URL every time the app opens.

### 3.2 Category selection

Show these options:
- Nouns
- Adjectives
- Adverbs
- Verbs
- Noun/verb compounds
- All

One category or All may be selected. All uses only the five vocabulary sheets and excludes `Ví dụ`.

### 3.3 Start action

Enable `START` only when:
- Data has loaded successfully.
- At least one vocabulary row is valid.
- A category has been selected.

## 4. Quiz

### 4.1 Default quiz mode

Default direction:
- Japanese to Vietnamese.
- Prompt: column A.
- Correct answer: column B.
- Distractors: columns D, F, and H.

All four answers must come from the same row. This prevents mismatched Japanese/Vietnamese pairs.

Example:

Prompt: `気分`

A. đại hội thể thao  
B. tâm trạng, tinh thần  
C. bóng dáng  
D. chợ đồ cũ  

Answer: B

### 4.2 Answer generation

- Create exactly four choices.
- Use B as the correct answer.
- Use D, F, and H as the three distractors.
- Do not generate new meanings.
- Do not source choices from `Ví dụ`, another sheet, or a different row.
- Shuffle choice positions before displaying a question.
- A correct answer must not remain in a fixed position.

### 4.3 Question selection

- Randomly select questions from the selected category/categories.
- Do not repeat a question within one round.
- When all questions in a round have been used, start a new round automatically.
- Shuffle question order for every new round.
- Allow unlimited rounds.

## 5. Answer Feedback

After the user selects an answer:

### Correct answer
- Turn the selected answer green.
- Display `CORRECT`.
- Disable all answers.
- Show `CONTINUE`.

### Wrong answer
- Turn the selected answer red.
- Turn the correct answer green.
- Display `INCORRECT`.
- Disable all answers.
- Show `CONTINUE`.

Do not advance automatically. Advance only when the user presses `CONTINUE`.

Before showing the next question:
- Clear the previous answer states.
- Load the next question.
- Generate a new shuffled choice order.

## 6. Statistics

During the quiz, display:
- Total answers
- Correct answers
- Incorrect answers
- Accuracy

Accuracy is calculated as:

`Accuracy = Correct answers / Total answers × 100%`

Update statistics immediately after an answer is submitted.

## 7. Exit

Keep an `EXIT` control visible during the quiz.

On exit:
1. Display a confirmation dialog.
2. Offer `CONTINUE QUIZ` and `EXIT`.
3. If the user exits, end the current session.
4. Display final statistics.
5. Allow the user to return to the main screen.

## 8. Future Reverse-Direction Mode

Keep the quiz data and logic structured so a Vietnamese-to-Japanese mode can be added later.

Reverse-direction behavior:
- Prompt: column B.
- Correct answer: column A.
- Distractors: columns C, E, and G.

Do not implement this mode unless it is enabled later. Both directions must preserve the same-row Japanese/Vietnamese relationship.

## 9. Interface

Use a minimalist style:
- Light background.
- Clear layout.
- Limited color palette.
- Centralized prompt.
- Large, touch-friendly answer buttons.
- No complex animations.
- Responsive behavior for desktop and mobile.

Required answer colors:
- Green: correct.
- Red: incorrect.
- White or gray: default.

## 10. Technical Requirements

- Separate UI, data access, and quiz logic.
- Cache loaded source data in memory or an appropriate session cache.
- Do not reload the source after every question.
- Persist the Google Sheets URL locally.
- Preserve original workbook data.
- Use real data only; do not include fake quiz data in the production build.
- Use clear, maintainable, extensible code.
- Prefer widely supported technologies that are easy to deploy on free hosting.
- Provide clear setup, Google Sheets connection, run, and deployment instructions.

## 11. Acceptance Criteria

The implementation is complete when:
1. It reads exactly eight columns and ignores no header row assumptions.
2. It loads all five vocabulary sheets and excludes `Ví dụ` by default.
3. It supports both `.xlsx` upload and Google Sheets URL connection.
4. One valid row produces one question.
5. Every question has exactly four choices from the same row.
6. Japanese-to-Vietnamese mode uses B, D, F, and H.
7. Invalid data is detected and reported.
8. Answers are shuffled and correct-answer positions vary.
9. Questions do not repeat within a round.
10. A new shuffled round begins after the previous round is completed.
11. Correct and incorrect feedback uses green and red reliably.
12. `CONTINUE` is required before advancing.
13. The quiz can be exited at any time.
14. Live and final statistics are accurate.
15. The interface works on desktop and mobile.
