// Written by Claude from the project brief, the explorer's model.js and the code. Plain data, no code.
// The example project was never run, so every screen is an illustrative wireframe drawn from the JSX, not a screenshot.
// One screen (annotate-next) also has a phone view: `views` lists the other pictures of the same screen.
// Step ranges count the steps of the model's scenarios from 1; `source` paths are relative to the project root.
window.STORIES = {
  project: 'Image Annotation Tool',
  summary: 'An admin uploads batches of images, annotators draw labelled boxes on them, and reviewers approve each task or reject it with a comment; the admin then exports the approved boxes as one COCO JSON file. The project has never been run, so the screens are wireframes drawn from the code.',
  model: '../architecture-explorer/model.js',
  explorer: '../architecture-explorer/index.html',

  personas: [
    { id: 'admin', name: 'Admin', desc: 'Uploads batches of images and exports approved annotations. Role "admin"; works on /admin.',
      goals: ['Get a batch of images in front of annotators', 'Download every approved box as one file'] },
    { id: 'annotator', name: 'Annotator', desc: 'Claims a task, draws and labels boxes, submits it for review and fixes rejected tasks. Role "annotator"; works on /annotate.',
      goals: ['Always have the next image to work on', 'Know what to fix when a task comes back'] },
    { id: 'reviewer', name: 'Reviewer', desc: 'Works through the review queue and approves each task or rejects it with a comment. Role "reviewer"; works on /review.',
      goals: ['Check submitted tasks oldest first', 'Send wrong work back with a reason'] }
  ],

  stories: [
    // ───────────── Admin ─────────────
    { id: 'upload-batch', title: 'Upload a batch of images', actor: 'admin',
      want: 'to upload a named batch of JPEG and PNG files in one go',
      soThat: 'each image becomes a task that annotators can pick up straight away',
      scenario: 'upload', steps: [1, 17],
      acceptance: [
        'Given an admin with a batch name and at least one file chosen, when they click Upload, then the API stores every file and answers 201 with the new image ids, and the page says "<n> images uploaded. One annotation task was created for each."',
        'Upload stays disabled until a file is chosen, the batch name is required, and the file picker offers JPEG and PNG only.',
        'A file that is not image/jpeg or image/png fails the whole request with 415 "unsupported file type: <name>"; no image or task of that request is saved.',
        'Each image gets exactly one task, created as pending, so annotators can claim it at once.',
        'The thumbnail (at most 320 x 320 px) and the image\'s width and height are made afterwards by the worker; until then the review queue lists the task without a thumbnail.',
        'Only the admin role may upload; other roles get 403.'
      ],
      screens: [
        { src: '../architecture-explorer/img/admin-upload.svg', step: 1, kind: 'wireframe', illustrative: true,
          caption: 'The admin page with a batch of 24 files chosen and the line shown once the upload has answered. The export lines at the bottom belong to the export story. Illustrative wireframe drawn from AdminUploadPage.tsx, not a screenshot: the example project was never run.',
          alt: 'Wireframe of the admin page: batch name "street scenes, May", a file picker with 24 files, an Upload button and the line "24 images uploaded. One annotation task was created for each."; below, the Export section with an export marked done and a download link.' }
      ],
      source: [
        { path: 'web/src/pages/AdminUploadPage.tsx', line: 30, label: 'Upload form: batch name, JPEG/PNG picker, Upload' },
        { path: 'web/src/pages/AdminUploadPage.tsx', line: 42, label: '"<n> images uploaded" line' },
        { path: 'api/app/routes/images.py', line: 30, label: 'upload_batch(): admin only, one pending task per image' },
        { path: 'api/app/routes/images.py', line: 39, label: '415 for other file types' },
        { path: 'db/migrations/001_init.sql', line: 25, label: 'tasks.image_id UNIQUE: one task per image' },
        { path: 'worker/jobs/thumbnail.py', line: 14, label: 'generate_thumbnail(): thumbnail, width, height' },
        { path: 'web/src/pages/ReviewQueuePage.tsx', line: 35, label: 'Queue shows a task without a thumbnail' }
      ],
      status: 'implemented',
      notes: 'Files are stored in MinIO before the database commit, so a request that fails on a later file leaves the earlier files in MinIO without rows; nothing cleans them up (open question in the project brief). The page shows no error when an upload fails: the request throws and nothing catches it. nginx accepts request bodies up to 200 MB (web/nginx.conf line 7).',
      tags: ['upload', 'admin'] },

    // ───────────── Annotator ─────────────
    { id: 'annotate-next', title: 'Annotate the next image', actor: 'annotator',
      want: 'to be handed the next image that needs boxes, draw labelled boxes on it and submit it',
      soThat: 'every image is annotated once, by one person, and goes to review',
      scenario: 'annotate', steps: [1, 24],
      acceptance: [
        'Given the annotator has no task in progress, when they open /annotate, then the oldest pending task is claimed for them: it moves from pending to in_progress and they become its assignee.',
        'If they already have a task in progress, opening the page returns that task instead of claiming another.',
        'Two annotators never get the same task: the claim locks the row with FOR UPDATE SKIP LOCKED.',
        'With no pending task the API answers 404 "no pending tasks" and the page says "No pending tasks. Check back after the next upload."',
        'Dragging on the image adds a box with the current label (default "object"); a box of 2 px or less in either direction (original-image pixels) is dropped; double-clicking a box removes it.',
        '"Submit for review" is disabled while there is no box, and the API refuses to submit a task without annotations (422).',
        'Submit first replaces all the task\'s boxes, then moves the task from in_progress to submitted, then claims the next task. "Save draft" only stores the boxes.',
        'Only the assigned annotator may save boxes or submit (403 otherwise), and boxes can change only while the task is in_progress (409 otherwise).'
      ],
      screens: [
        { src: '../architecture-explorer/img/annotate-page.svg', step: 15, kind: 'wireframe', illustrative: true,
          caption: 'The annotate page with boxes drawn, just before "Submit for review". Illustrative wireframe drawn from AnnotatePage.tsx, not a screenshot: the example project was never run.',
          alt: 'Wireframe of the Annotate page: "Task #12 - street-0042.jpg", a Label field set to "car", the image with two boxes labelled car, the hint "Drag to draw a box, double-click a box to remove it.", Save draft and Submit for review buttons, and on the right "Rejected (1)" with task #7 and a Fix button.',
          // the same screen on a phone: the reader switches between the views and leaves feedback on each
          view: 'desktop',
          views: [
            { view: 'phone', src: 'img/annotate-phone.svg',
              caption: 'The same page on a phone, 390 px wide. The page has no layout styles, so it is one column: the image shrinks to the width of the screen and the Rejected list moves below the buttons. The image listens to mouse events only (onMouseDown and onMouseUp in BoundingBoxCanvas.tsx), so a finger dragged on it does not draw a box. Illustrative wireframe drawn from AnnotatePage.tsx and BoundingBoxCanvas.tsx, not a screenshot: the example project was never run.',
              alt: 'Wireframe of the Annotate page at phone width: the header on two lines, "Task #12 - street-0042.jpg", the Label field, the image shrunk to the width of the screen with two boxes labelled car, the hint, Save draft and Submit for review, and below them "Rejected (1)" with task #7 and a Fix button.' }
          ] }
      ],
      source: [
        { path: 'web/src/pages/AnnotatePage.tsx', line: 15, label: 'AnnotatePage' },
        { path: 'api/app/routes/tasks.py', line: 69, label: 'claim_next_task(): resume or claim the oldest pending' },
        { path: 'api/app/routes/tasks.py', line: 83, label: 'FOR UPDATE SKIP LOCKED' },
        { path: 'web/src/components/BoundingBoxCanvas.tsx', line: 26, label: 'finishDrag(): new box, 2 px minimum' },
        { path: 'web/src/components/BoundingBoxCanvas.tsx', line: 43, label: 'Mouse events only: a finger drag draws nothing' },
        { path: 'api/app/routes/annotations.py', line: 33, label: 'replace_annotations(): in_progress and assignee only' },
        { path: 'api/app/routes/tasks.py', line: 103, label: 'submit_task(): at least one box' },
        { path: 'web/src/api/client.ts', line: 78, label: 'claimNextTask(): any error becomes "no task"' }
      ],
      status: 'implemented',
      notes: 'Labels are free text; there is no list of allowed labels. An empty Label field gives boxes with an empty label, which the API refuses (422) when they are saved. The page shows no message when a save or a submit fails, and claimNextTask() turns every error, not only the 404, into "No pending tasks".',
      tags: ['annotation'] },

    { id: 'fix-rejected', title: 'See why my task was rejected and fix it', actor: 'annotator',
      want: 'to see which of my tasks were rejected and the reviewer\'s comment, then reopen one, correct its boxes and submit it again',
      soThat: 'rejected work gets back to review without starting over',
      scenario: 'review', steps: [13, 24],
      acceptance: [
        'Given a task of theirs was rejected, when the annotator opens /annotate, then the "Rejected (n)" list shows it with its file name, the reviewer\'s last comment and a Fix button.',
        'The list holds only the annotator\'s own rejected tasks (GET /api/tasks?status=rejected&mine=true).',
        'Fix saves the boxes of the task that is open, then reopens the rejected task: it moves from rejected to in_progress and opens with its previous boxes.',
        'The reopened task shows "Reviewer comment: …" above the image.',
        'Only the assigned annotator can reopen a task (403 otherwise); reopening a task that is not rejected answers 409.',
        'Submitting again follows the rules of the first submit and puts the task back in the review queue; each review is kept as its own row.'
      ],
      screens: [
        { src: '../architecture-explorer/img/annotate-page.svg', step: 16, kind: 'wireframe', illustrative: true,
          caption: 'The annotator reads the comment in the Rejected list and clicks Fix. Illustrative wireframe drawn from AnnotatePage.tsx, not a screenshot: the example project was never run.',
          alt: 'Wireframe of the Annotate page: on the right, "Rejected (1)" lists "#7 street-0031.jpg: "too loose"" with a Fix button; on the left, the task in progress with two boxes.' },
        { src: 'img/fix-rejected.svg', step: 21, kind: 'wireframe', illustrative: true,
          caption: 'After Fix: task #7 is open again with the reviewer\'s comment above the image, its loose box from the first attempt, and a tighter box just drawn; double-clicking the loose box removes it. Illustrative wireframe drawn from AnnotatePage.tsx, not a screenshot: the example project was never run.',
          alt: 'Wireframe of the Annotate page after Fix: "Task #7 - street-0031.jpg", the note "Reviewer comment: too loose", a Label field set to "car", the image with a large loose box and a tight box around the same car, Save draft and Submit for review buttons, and "Rejected (0)" on the right.' }
      ],
      source: [
        { path: 'web/src/pages/AnnotatePage.tsx', line: 74, label: 'Rejected list with comment and Fix' },
        { path: 'web/src/api/client.ts', line: 79, label: 'listMyRejectedTasks()' },
        { path: 'api/app/routes/tasks.py', line: 54, label: 'list_tasks(): status and mine filters' },
        { path: 'web/src/pages/AnnotatePage.tsx', line: 42, label: 'reopen(): save the open task, then reopen' },
        { path: 'api/app/routes/tasks.py', line: 118, label: 'reopen_task(): assignee only' },
        { path: 'api/app/state_machine.py', line: 43, label: 'rejected + reopen → in_progress' },
        { path: 'web/src/pages/AnnotatePage.tsx', line: 57, label: '"Reviewer comment" on the open task' }
      ],
      status: 'implemented',
      notes: 'Reopening does not close the task the annotator was working on, so they can have two tasks in progress; after submitting one, the page resumes the other (open question in the project brief). Only the last review travels with a task, so earlier comments on a task rejected twice are in the database but not shown.',
      tags: ['annotation', 'review', 'rework'] },

    // ───────────── Reviewer ─────────────
    { id: 'review-reject', title: 'Reject a task with a comment', actor: 'reviewer',
      want: 'to look at the oldest submitted task and send it back with a comment that says what is wrong',
      soThat: 'the annotator knows what to fix',
      scenario: 'review', steps: [1, 12],
      acceptance: [
        'Given submitted tasks exist, when the reviewer opens /review, then the queue lists them oldest first (by last status change), each with its thumbnail when ready, task number, file name and box count, and the first one is selected.',
        'The selected task\'s image and boxes are shown read-only.',
        'Reject stays disabled until a comment is typed, and the API refuses a reject with a blank comment (422 "a comment is required when rejecting").',
        'Rejecting moves the task from submitted to rejected and stores a review with the reviewer, the decision and the comment.',
        'After the decision the page reloads the queue, clears the comment and selects the oldest remaining task.',
        'Only the reviewer role may load the queue or decide (403 otherwise); deciding on a task that is no longer submitted answers 409.'
      ],
      screens: [
        { src: '../architecture-explorer/img/review-queue.svg', step: 7, kind: 'wireframe', illustrative: true,
          caption: 'The review queue with the oldest task selected; Reject stays disabled until a comment is typed. Illustrative wireframe drawn from ReviewQueuePage.tsx, not a screenshot: the example project was never run.',
          alt: 'Wireframe of the Review queue page: "Review queue (3)" with three submitted tasks and their thumbnails, the first selected; its image with two boxes; an empty comment box "Comment (required when rejecting)", a green Approve button and a greyed-out Reject button.' }
      ],
      source: [
        { path: 'web/src/pages/ReviewQueuePage.tsx', line: 7, label: 'ReviewQueuePage' },
        { path: 'api/app/routes/reviews.py', line: 24, label: 'review_queue(): submitted, oldest first' },
        { path: 'web/src/pages/ReviewQueuePage.tsx', line: 50, label: 'Reject disabled without a comment' },
        { path: 'api/app/routes/reviews.py', line: 42, label: '422 when rejecting without a comment' },
        { path: 'api/app/routes/reviews.py', line: 34, label: 'review_task(): decide, store the review' },
        { path: 'api/app/state_machine.py', line: 42, label: 'submitted + reject → rejected' },
        { path: 'api/app/routes/tasks.py', line: 38, label: 'apply_action(): 409 for an illegal move, 403 for a wrong role' }
      ],
      status: 'implemented',
      notes: 'Nothing locks a task while a reviewer looks at it: two reviewers see the same queue, and the second decision on a task answers 409, which the page does not show.',
      tags: ['review'] },

    { id: 'review-approve', title: 'Approve a task', actor: 'reviewer',
      want: 'to approve a submitted task whose boxes are right',
      soThat: 'it is final and goes into the next export',
      scenario: 'review', steps: [25, 30],
      acceptance: [
        'Given a submitted task is selected, when the reviewer clicks Approve, then the task moves from submitted to approved and a review with decision "approved" is stored.',
        'Approve needs no comment; a comment typed before approving is stored with the review.',
        'Approved is final: no action leads out of it, so the task can no longer be edited, rejected or reopened (409).',
        'The approved task leaves the queue; the page reloads the queue and selects the oldest remaining task. Nothing else confirms the decision.',
        'Only approved tasks are written to an export.',
        'Only the reviewer role may approve (403 otherwise); a task that is not submitted cannot be approved (409).'
      ],
      screens: [
        { src: '../architecture-explorer/img/review-queue.svg', step: 25, kind: 'wireframe', illustrative: true,
          caption: 'The reviewer approves the selected task; no comment is needed. Illustrative wireframe drawn from ReviewQueuePage.tsx, not a screenshot: the example project was never run.',
          alt: 'Wireframe of the Review queue page: "Review queue (3)", task #12 selected with two boxes, an empty comment box, a green Approve button and a greyed-out Reject button.' },
        { src: 'img/review-after-approve.svg', step: 30, kind: 'wireframe', illustrative: true,
          caption: 'After approving: the queue holds two tasks and the next one is selected, with the comment box empty. Illustrative wireframe drawn from ReviewQueuePage.tsx, not a screenshot: the example project was never run.',
          alt: 'Wireframe of the Review queue page after an approval: "Review queue (2)" listing "#15 street-0047.jpg (4 boxes)", selected, and "#16 street-0050.jpg (1 boxes)"; the image of task 15 with two car boxes and two person boxes; an empty comment box, Approve, and a greyed-out Reject.' }
      ],
      source: [
        { path: 'web/src/pages/ReviewQueuePage.tsx', line: 49, label: 'Approve button' },
        { path: 'web/src/pages/ReviewQueuePage.tsx', line: 23, label: 'decide(): send, then reload the queue' },
        { path: 'api/app/routes/reviews.py', line: 34, label: 'review_task()' },
        { path: 'api/app/state_machine.py', line: 41, label: 'submitted + approve → approved' },
        { path: 'api/app/state_machine.py', line: 46, label: 'TERMINAL_STATUSES: approved' },
        { path: 'worker/jobs/export_coco.py', line: 18, label: 'Export reads approved tasks only' }
      ],
      status: 'implemented',
      notes: 'The review page does not show earlier reviews of a resubmitted task, only its image and boxes. Nothing in the code undoes an approval. The queue writes the box count as "(n boxes)" even for one box (ReviewQueuePage.tsx line 36).',
      tags: ['review'] },

    // ───────────── Admin ─────────────
    { id: 'export-coco', title: 'Export approved annotations', actor: 'admin',
      want: 'to export the boxes of every approved task as one COCO JSON file and download it',
      soThat: 'all approved work leaves the tool as one standard file',
      scenario: 'export', steps: [1, 22],
      acceptance: [
        'Given the admin is on /admin, when they click "Export approved annotations (COCO)", then an export is created with status queued, the API answers 202 and the page shows "Export #<id>: queued".',
        'The page asks for the export\'s status every 2 seconds until it is done or failed, and shows each status.',
        'The worker writes one file with the boxes of every task that is approved when the job runs: images, annotations (bbox as x, y, width, height in original-image pixels, and area) and categories, one per distinct label, numbered in order of first appearance.',
        'When the export is done the page shows "Download COCO JSON (<n> images)", a link to the file in MinIO that is valid for one hour.',
        'If the job fails the export is marked failed and the page stops asking; nothing retries it.',
        'Only the admin role may request or poll an export (403 otherwise); an unknown export id answers 404.'
      ],
      screens: [
        { src: 'img/export-done.svg', step: 21, kind: 'wireframe', illustrative: true,
          caption: 'The admin page once export #4 is done, with its download link. Illustrative wireframe drawn from AdminUploadPage.tsx, not a screenshot: the example project was never run.',
          alt: 'Wireframe of the admin page: an empty upload form with Upload greyed out; below, the Export section with the button "Export approved annotations (COCO)", the line "Export #4: done" and the link "Download COCO JSON (18 images)".' }
      ],
      source: [
        { path: 'web/src/pages/AdminUploadPage.tsx', line: 45, label: 'Export button, status line, download link' },
        { path: 'web/src/pages/AdminUploadPage.tsx', line: 21, label: 'Polls every 2 s until done or failed' },
        { path: 'api/app/routes/export.py', line: 25, label: 'request_export(): 202, queued' },
        { path: 'api/app/routes/export.py', line: 37, label: 'get_export(): 404 for an unknown id' },
        { path: 'worker/jobs/export_coco.py', line: 51, label: 'export_approved(): running, done or failed' },
        { path: 'worker/jobs/export_coco.py', line: 24, label: 'build_coco(): images, annotations, categories' },
        { path: 'api/app/storage.py', line: 36, label: 'presigned_url(): valid 3600 s' }
      ],
      status: 'implemented',
      notes: 'The page keeps the export only in memory: after a reload there is no list of past exports and no route that lists them, so the link is lost. task_count is the number of images in the file. The job may run for at most 600 s (api/app/queue.py line 23).',
      tags: ['export', 'admin'] }
  ]
};
