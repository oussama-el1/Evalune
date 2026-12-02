# Question import

Owner: Member 3

The feature parses strict CSV and DOCX templates in the browser, stores the
draft per exam, and lets the teacher review and correct questions before they
are saved.

## Wizard integration

The exam wizard renders the page-level components. Their child components are
internal presentation components.

```tsx
<ImportUploadPage
    examId={examId}
    onBack={openAddQuestions}
    onReview={openImportPreview}
/>

<ImportPreviewPage
    examId={examId}
    onBack={openImportUpload}
    onNext={openSchedule}
    onSaveQuestions={saveImportedQuestions}
/>
```

`onSaveQuestions` receives payloads compatible with the question creation
contract. The parent owns the organization and exam state, so it must create
the questions, append the returned IDs to the existing exam question IDs, and
replace the exam's ordered question selection. `onNext` advances to scheduling
only after the save succeeds and the teacher clicks Continue.

Do not register temporary import routes. The real exam wizard supplies the
exam ID and navigation callbacks.
