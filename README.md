# AVS True/False Practice

Static practice site for Audio and Video Signals (AVS), Module 1 – Audio Signals.

## Run locally

From the directory containing `index.html`, run:

```sh
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). The HTTP server allows the browser to fetch the question JSON.

## Deploy to GitHub Pages

1. Put the five project files in the root of a GitHub repository and push them to the `main` branch.
2. In the repository, go to **Settings → Pages**. Under **Build and deployment**, select **Deploy from a branch**, choose **main** and **/ (root)**, then save.
3. When Pages finishes deploying, open the site URL shown in **Settings → Pages**. Keep the JSON beside `index.html` so the relative URL works on repository Pages sites.

## Practice and question data

- **Scored practice** shuffles questions with official, draft-solution, or lecture-based answers. Select **All years** or a specific exam year. Correct answers earn +1, incorrect answers earn −1, and skips earn 0.
- **Wrong-answer review** shuffles questions you previously answered incorrectly. A correct retry clears the question from future review sessions. A skip leaves it in the review list.
- **Unscored review** shuffles questions flagged for review or otherwise ineligible for scoring and records your choices without awarding points.
- The site keeps per-question history in localStorage for the current browser profile and site address. A new session resets session progress and score. Saved wrong answers persist after a reload.
- The updated file contains 202 questions from 2020–2026, all with Chinese translations and explanations. The 194 scored questions comprise 18 official, 7 draft-solution, and 169 lecture-based answers. The 8 questions marked `needs_review` appear in Unscored review with their explanations.
- English appears first, and **Show Chinese** toggles the translation. After you answer or skip, feedback shows the supplied answer when eligible, its source label and reference when available, and the Chinese explanation.
- The exam-year filter uses the supplied `exam_date`. The two files named `exam_2026_01_19` and `exam_2026_01_19(1)` are listed under 2025 because their records specify 6 November 2025.
