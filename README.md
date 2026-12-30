# Khokan Sarkar Books: website and blog

Source of https://khokansarkar-books.github.io

The site is organised as **series → book → posts**. The home page, book pages, series pages and blog filters are all built from the files below, so you never edit a list by hand.

| Folder | One file for each | The file name becomes |
| --- | --- | --- |
| `_series/` | Series | `/series/<name>/` |
| `_books/` | Book | `/books/<name>/` |
| `_posts/` | Post | `/<title>/` |

## Add a post to a book

1. Copy `_drafts/post-template.md` to `_posts/YYYY-MM-DD-short-title.md`.
2. Set `book:` to the file name of the book in `_books/`, without `.md`. For example `book: databricks-lakeflow`. The post then appears under that book, its series and the blog.
3. Add a 1200 × 630 px social image to `assets/images/` and name it in `image:`.
4. Open a pull request. The site updates a minute or two after it is merged.

## Add a book

1. Copy a file in `_books/` and change it. `series:` is the file name of the series, and `order:` is the book's place on the shelf.
2. Add the cover to `assets/images/books/`, 360 px wide.

## Add a series

Copy a file in `_series/` and change it. `color:` is used for the shelf, links and buttons, so choose one that is dark enough to read on white.

## Practice exams

The questions are JSON inside two JavaScript files, `assets/exams/associate.js` and `assets/exams/professional.js`. Each question looks like this:

```json
{"id": "A151", "section": 2, "topic": "COPY INTO", "question": "...", "options": ["...", "...", "...", "..."], "answer": 0, "why": "..."}
```

- `section` is the position in the `sections` list at the top of the file. `answer` is the position of the right option, from 0 to 3.
- Put code between backticks. Options are shuffled, so never write "option A" or "the last answer".
- Give each new question a new `id`, and do not reuse old ones. Readers' saved progress uses them.
- When an exam changes, update `sections`, `questionsPerExam` and `minutes` in the same file, and the guide link in `practice/`.
- Run `node tools/check-exams.js` before you open a pull request.
- Write new questions. Do not copy them from the books or from a real exam.

## Rules

- Write new text. Do not paste from the books, because KDP Select ebooks must be exclusive to Amazon.
- One real problem per post, 400 to 800 words, with sources for product facts.
- Posts teach first. The book box at the end is added for you.
