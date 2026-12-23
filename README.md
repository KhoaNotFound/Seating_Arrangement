# Exam Seating Arrangement

A web app that builds seating charts for exam and test rooms. It seats students by **candidate number**, or by **list number** when candidate numbers haven't been assigned yet.

**Live app:** https://khoanotfound.github.io/Seating_Arrangement/

The interface is in Vietnamese by default. Use the **English** / **Tiếng Việt** button in the header to switch languages. The choice is remembered, and it also sets the language of the chart and of exported files.

## Features (demo version)

- **Importing the list:** Excel (.xlsx, .xls), .ods or .csv files, or paste straight from Excel. The app detects the No., Candidate No., Full name (including names split into family/middle name and given name, or merged cells), Date of birth and Class columns, with Vietnamese or English headers. A template file and sample data are included.
- **Students who dropped out:** a student whose name is in red (.xls and .xlsx files) or whose note says "Bỏ học" keeps their seat in candidate-number order, but the seat is left empty and labelled "Bỏ học" instead of the name. Hidden and empty sheets are not offered for import, and a room sheet is opened first rather than a whole-grade "DS…" sheet.
- **Room layout:** room size in rows × columns of desks, number of desks in use, and seats per desk (default 7 rows × 3 columns × 2 seats). A button fits the number of rows to the class size.
- **8 seat-filling orders:** one after another down columns or across rows (zigzag or same direction), plus 4 spaced-out orders that discourage copying: checkerboard, every other column, every other row, and diagonal.
- **Even columns:** with the column orders, candidates are spread evenly across the columns (on by default). Each column is still filled top to bottom (zigzag columns bottom to top), and the empty seats end up in the back rows of every column instead of leaving one column half empty. Example: 33 candidates in 7 rows × 3 columns × 2 seats sit 11 per column, not 14, 14 and 5.
- **Multi-seat desks:** the sequential orders fill a desk completely before moving on. The spaced-out orders work seat by seat, so checkerboard and every-other-column give each desk one candidate first, and desk mates never have consecutive candidate numbers. The preview numbers every seat.
- **Layout:** on a computer, the settings column on the left scrolls while the chart frame stays fixed. Scroll over the chart to zoom around the pointer, and drag to pan. There are also −, + and "Fit" buttons. On a phone, the page splits into 3 screens (List, Layout, Chart) with a tab bar at the bottom, and seats are swapped by tapping.
- **Room details filled in for you:** the exam name, council/school, room, subject, date and session are read from the lines above the table in the file and filled into section 2 for the teacher to check. This currently recognises Vietnamese-style headings.
- **Illustrated filling order:** every option (columns or rows, zigzag or same direction, starting corner) has a small coloured diagram. "Preview of your room" draws your actual rows × columns, the door and the proctor desk, and numbers each desk in order.
- **Ordering:** by candidate number, list number, given name, order in the file, or random. Seats are filled down columns or across rows (straight or zigzag), starting from the corner you choose.
- **Markers** for the door, proctor 1's desk and where proctor 2 sits.
- **Manual editing** (on/off button): click a candidate on the chart to open a small menu above the seat with **Move**, **Edit** and **Delete**. Move asks for a second seat: an occupied seat swaps the two candidates, an empty seat just moves them. Edit changes the candidate number and full name. Changes are kept only after clicking **Save**; **Discard changes** restores the chart, and the app reminds you to save before switching sheets, loading a file, exporting or leaving the page.
- **Download this chart:** PNG, PDF, Word (A4, following the standard Vietnamese "Sơ đồ bố trí chỗ ngồi học sinh" seating-chart layout), Excel, or print directly.
- **Download all charts (ZIP):** one subject per download, for every room sheet in the imported file. The ZIP is named after the subject (`So_do_cho_ngoi_<subject>_<file>.zip`) and holds one folder per sheet. Room sheets get a Word chart (.docx, the same layout as the single Word download); summary sheets (such as "DS6"), empty and hidden sheets get an empty folder. Each room's rows × columns × seats per desk can be set in a table and is remembered by room name for later exams; a room that is too small blocks the download until it is enlarged. Unsaved manual edits must be saved first.
- Vietnamese and English interface, light theme by default with a dark mode, large text, and adjustable font size.

## Privacy

Everything runs in the browser. The student list is **never uploaded and never stored**: there is no server and no database, so reloading the page clears the list. The browser only remembers the room setup and display preferences (theme, font size, language).

After the first visit, the browser also keeps a copy of the app's own files (not any student data) through a service worker, so the app still opens and works if GitHub Pages is down. When the app cannot start at all, a "Web đang bảo trì" (under maintenance) screen is shown instead of a blank or error page; a mistyped address shows a Vietnamese 404 page that returns to the app; and if part of the app fails to load while in use, a banner offers to reload the page.

## Development

```bash
npm install
npm run dev      # dev server at http://localhost:5173
npm test         # tests for the seating algorithm and list parsing
npm run build    # bundle into dist/
```

Every push to `main` triggers GitHub Actions ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)) to run the tests, build, and deploy to GitHub Pages. Pull requests only run the tests and the build.

## Project structure

| File | Contents |
| --- | --- |
| `src/arrange.js` | Sorting and seat-filling algorithm |
| `src/parse-table.js` | Column detection, turning a table into a candidate list |
| `src/xls-colors.js` | Reads font colours from .xls and .xlsx files to find names marked in red |
| `src/meta.js` | Reading exam details from the lines above the table |
| `src/read-file.js` | Reading Excel/CSV files, generating the template |
| `src/render.js` | Drawing the chart and the candidate table |
| `src/preview.js` | Filling-order diagrams and the room preview |
| `src/export.js` | PNG, PDF, Word and Excel export |
| `src/batch.js` | Sorting sheets into room / summary / empty and building the ZIP of Word charts |
| `src/i18n.js` | Vietnamese and English interface strings |
| `src/main.js` | User interface, manual editing mode |

### Adding or changing interface text

All user-facing text lives in `src/i18n.js`, with one dictionary per language (`vi`, `en`). In `index.html`, an element marked `data-i18n="key"` gets its text from the dictionary. `data-i18n-html`, `data-i18n-placeholder`, `data-i18n-title` and `data-i18n-aria-label` do the same for HTML content and attributes. In JavaScript, call `t('key', ...args)`. Add each new key to both dictionaries; a key missing from `en` falls back to Vietnamese.
