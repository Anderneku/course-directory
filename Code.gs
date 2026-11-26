const API_URL = "https://course-directory-bice.vercel.app/api/registration";

// ============================================================
// CONFIGURATION
// ============================================================

const PROFILE_PHOTO_QUESTION = "Upload Your Main Profile Picture";
const ADDITIONAL_PHOTOS_QUESTION = "Additional Photos? (Optional)";

const MAX_PHOTO_SIZE = 10 * 1024 * 1024;
const MAX_ADDITIONAL_PHOTOS = 5;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp"
];

const REGISTRATION_RETRY_SHEET = "Registration Retry Queue";
const PHOTO_RETRY_SHEET = "Photo Retry Queue";

const MAX_RETRY_ATTEMPTS = 3;
const RETRY_DELAYS_MINUTES = [0.25, 1, 3];

const EMAIL_WORKER_BATCH_SIZE = 3;

const REGISTRATION_RETRY_HEADERS = [
  "submission_id",
  "spreadsheet_id",
  "response_sheet_id",
  "row_number",
  "attempts",
  "next_retry_at",
  "status",
  "last_error",
  "created_at",
  "updated_at"
];

const PHOTO_RETRY_HEADERS = [
  "submission_id",
  "spreadsheet_id",
  "response_sheet_id",
  "row_number",
  "attempts",
  "next_retry_at",
  "status",
  "last_error",
  "created_at",
  "updated_at"
];


// ============================================================
// WEBHOOK UTILITIES
// ============================================================

function getWebhookSecret() {
  const secret = PropertiesService
    .getScriptProperties()
    .getProperty("WEBHOOK_SECRET");

  if (!secret) {
    throw new Error(
      "WEBHOOK_SECRET is missing from Apps Script Script Properties."
    );
  }

  return secret;
}


function getWebhookHeaders() {
  return {
    "x-webhook-secret": getWebhookSecret()
  };
}


/**
 * Parses an API response.
 *
 * Never use this helper for the email-next endpoint because
 * that response contains a plaintext claim code.
 */
function parseApiResponse(response, operation) {
  const status = response.getResponseCode();
  const responseBody = response.getContentText();

  let result;

  try {
    result = JSON.parse(responseBody);
  } catch (error) {
    Logger.log(operation + " returned invalid JSON.");
    Logger.log("HTTP status: " + status);
    Logger.log(
      "Response body: " + responseBody.substring(0, 1000)
    );

    throw new Error(
      operation +
      " returned invalid JSON. HTTP " +
      status
    );
  }

  return {
    status: status,
    result: result
  };
}


/**
 * Sends an authenticated JSON POST request.
 */
function postJson(endpoint, payload, operation) {
  const response = UrlFetchApp.fetch(
    endpoint,
    {
      method: "post",
      contentType: "application/json",
      headers: getWebhookHeaders(),
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    }
  );

  const parsed = parseApiResponse(response, operation);

  if (
    parsed.status < 200 ||
    parsed.status >= 300
  ) {
    throw new Error(
      operation +
      " failed. HTTP " +
      parsed.status +
      ": " +
      (
        parsed.result.message ||
        parsed.result.error ||
        "Unknown API error."
      )
    );
  }

  return parsed.result;
}


function testWebhookSecretConfiguration() {
  const secret = getWebhookSecret();

  Logger.log(
    "WEBHOOK_SECRET is configured. Length: " + secret.length
  );
}


// ============================================================
// TEST EMAIL FUNCTIONS
// ============================================================

function testClaimEmailFormat(recipient, fullName, claimCode) {
  if (
    typeof recipient !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.trim()) ||
    typeof fullName !== "string" ||
    !fullName.trim() ||
    typeof claimCode !== "string" ||
    !claimCode.trim()
  ) {
    throw new Error(
      "Provide a valid recipient, full name, and test claim code."
    );
  }

  MailApp.sendEmail({
    to: recipient.trim(),
    subject: "Your Course Directory Linking Code",
    body: `
Hello ${fullName.trim()},

Your registration for the 200 Level Computer Science Course Directory was successful.

Your Telegram account linking code is:

${claimCode.trim()}

Open the course directory through our Telegram bot and enter this code to link your Telegram account.

This code expires in 24 hours and can only be used once.

If you did not submit this registration, please contact the course directory organizers.
    `
  });

  Logger.log("Test email submitted to MailApp.");
}


function testEmailDelivery(recipient) {
  if (
    typeof recipient !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.trim())
  ) {
    throw new Error("Provide a valid test email recipient.");
  }

  Logger.log(
    "Effective user: " + Session.getEffectiveUser().getEmail()
  );

  Logger.log(
    "Active user: " + Session.getActiveUser().getEmail()
  );

  Logger.log(
    "Remaining email quota: " + MailApp.getRemainingDailyQuota()
  );

  MailApp.sendEmail({
    to: recipient.trim(),
    subject: "Course Directory - Email Delivery Test",
    body: "This is a test email from the Course Directory Apps Script."
  });

  Logger.log("Test email submission completed.");
}


// ============================================================
// GOOGLE FORM EVENT UTILITIES
// ============================================================

function getSubmissionId(e) {
  if (!e || !e.range) {
    throw new Error("Invalid Google Forms submission event.");
  }

  const sheet = e.range.getSheet();

  return `${sheet.getSheetId()}-${e.range.getRow()}`;
}


function getFormAnswer(values, question) {
  const answer = values[question];

  if (!answer || !answer.length) {
    return "";
  }

  return String(answer[0] || "").trim();
}


function getCheckboxAnswers(values, question) {
  const value = getFormAnswer(values, question);

  if (!value) return [];

  return value
    .split(",")
    .map(item => item.trim())
    .filter(Boolean);
}


/**
 * Preserves the existing Google Form field mappings.
 */
function buildRegistrationPayload(e) {
  if (!e || !e.namedValues || !e.range) {
    throw new Error(
      "This function requires a spreadsheet form-submit event."
    );
  }

  const values = e.namedValues;

  return {
    submissionId: getSubmissionId(e),

    student: {
      fullName: getFormAnswer(
        values,
        "Full name (as officially registered)"
      ),

      matricNumber: getFormAnswer(
        values,
        "Matriculation number"
      ),

      email: getFormAnswer(
        values,
        "Email address"
      )
    },

    profile: {
      displayName: getFormAnswer(
        values,
        "Preferred name / what should we call you?"
      ),

      bio: getFormAnswer(
        values,
        "Short introduction"
      ),

      personalityTraits: getFormAnswer(
        values,
        "A few words that describe you"
      ),

      hobbies: getCheckboxAnswers(
        values,
        "What are your hobbies?"
      ),

      freeTimeActivities: getFormAnswer(
        values,
        "What do you enjoy doing in your free time?"
      ),

      sports: getCheckboxAnswers(
        values,
        "What sports do you enjoy?"
      ),

      musicGenres: getCheckboxAnswers(
        values,
        "What kind of music do you listen to?"
      ),

      musicArtists: getFormAnswer(
        values,
        "Favourite music artists"
      ),

      favouriteMedia: getFormAnswer(
        values,
        "What movies, shows or anime do you enjoy?"
      ),

      conversationTopics: getFormAnswer(
        values,
        "What topics could you talk about for hours?"
      ),

      interestingFact: getFormAnswer(
        values,
        "What's something interesting about you that most people wouldn't guess?"
      ),

      wantsToTry: getFormAnswer(
        values,
        "What's one thing you've always wanted to learn or try?"
      ),

      socialPersonality: getFormAnswer(
        values,
        "Are you more of an introvert or extrovert?"
      ),

      idealFreeDay: getFormAnswer(
        values,
        "What's your ideal way to spend a free day?"
      ),

      passion: getFormAnswer(
        values,
        "What is something you're particularly passionate about?"
      ),

      preferredGroupActivities: getCheckboxAnswers(
        values,
        "What would you be interested in doing with other coursemates?"
      ),

      preferredConversationTopics: getCheckboxAnswers(
        values,
        "What kinds of conversations interest you?"
      ),

      meetingPreference: getFormAnswer(
        values,
        "Are you open to meeting and getting to know more coursemates?"
      )
    }
  };
}


// ============================================================
// GOOGLE FORMS TRIGGER
// ============================================================

/**
 * Main Google Forms spreadsheet trigger.
 *
 * Registration and photo processing are separate operations.
 * Email delivery is handled independently by Supabase outbox.
 */
function onFormSubmit(e) {
  const submissionId = getSubmissionId(e);

  try {
    processRegistrationSubmission(e);

  } catch (error) {
    Logger.log(
      "Registration failed for " +
      submissionId +
      ": " +
      error.message
    );

    try {
      enqueueRegistrationRetry(e, error);
    } catch (queueError) {
      Logger.log(
        "CRITICAL: Could not enqueue registration retry: " +
        queueError.message
      );
    }

    return;
  }

  try {
    enqueuePhotoRetry(e);
  } catch (error) {
    Logger.log(
      "WARNING: Registration succeeded, but photo job could not be queued: " +
      error.message
    );

    // Registration is already successful. Do not retry registration
    // because of a photo queue failure.
  }

  try {
    markRegistrationRetryCompleted(submissionId);
  } catch (error) {
    Logger.log(
      "WARNING: Could not mark registration retry completed: " +
      error.message
    );
  }

  Logger.log(
    "Registration processing completed for " + submissionId
  );
}


// ============================================================
// REGISTRATION PROCESSING
// ============================================================

/**
 * Performs ONLY registration.
 *
 * It does not upload photos or send emails.
 */
function processRegistrationSubmission(e) {
  const payload = buildRegistrationPayload(e);

  const result = postJson(
    API_URL,
    payload,
    "Registration API"
  );

  if (result.success !== true) {
    throw new Error(
      result.message || "Registration was not successful."
    );
  }

  if (!result.studentId) {
    throw new Error(
      "Registration API did not return a student ID."
    );
  }

  if (!result.emailJobId) {
    Logger.log(
      "WARNING: Registration response did not include emailJobId. " +
      "Verify that the new registration API is deployed."
    );
  }

  Logger.log(
    "Registration succeeded. Submission: " + payload.submissionId
  );

  Logger.log(
    "Duplicate registration: " + (result.duplicate === true)
  );

  // Do not expect or log a claim code here.
  return result;
}


// ============================================================
// PHOTO PROCESSING
// ============================================================

/**
 * Performs ONLY photo upload and finalization.
 *
 * It never calls the registration API or email endpoints.
 */
function processPhotoSubmission(e) {
  const submissionId = getSubmissionId(e);

  Logger.log("Starting photo processing: " + submissionId);

  const photoResult = uploadStudentPhotos(
    submissionId,
    e.namedValues
  );

  if (!photoResult.alreadyFinalized) {
    finalizeStudentPhotos(
      submissionId,
      photoResult.photos
    );
  }

  Logger.log(
    "Photo processing completed: " + submissionId
  );

  return photoResult;
}


// ============================================================
// EMAIL WORKER
// ============================================================

/**
 * Fetches and processes Supabase email outbox jobs.
 *
 * Supabase controls:
 * - Job availability
 * - Retry attempts
 * - Retry scheduling
 * - Processing leases
 *
 * Apps Script controls:
 * - MailApp submission
 * - Reporting the outcome
 *
 * Never log the job response or claim code.
 */
function processEmailQueue() {
  const lock = LockService.getScriptLock();

  if (!lock.tryLock(1000)) {
    Logger.log("Email worker is already running.");
    return;
  }

  try {
    for (
      let i = 0;
      i < EMAIL_WORKER_BATCH_SIZE;
      i++
    ) {
      const job = claimNextEmailJob();

      if (!job) {
        if (i === 0) {
          Logger.log("No pending email jobs.");
        }

        break;
      }

      processEmailJob(job);
    }

  } finally {
    lock.releaseLock();
  }
}


/**
 * Requests one job from the Supabase email outbox.
 *
 * This response contains a plaintext claim code.
 * Never log its body or the returned job.
 */
function claimNextEmailJob() {
  const response = UrlFetchApp.fetch(
    API_URL + "/email/next",
    {
      method: "post",
      contentType: "application/json",
      headers: getWebhookHeaders(),
      payload: JSON.stringify({}),
      muteHttpExceptions: true
    }
  );

  const status = response.getResponseCode();

  let result;

  try {
    result = JSON.parse(response.getContentText());
  } catch (error) {
    throw new Error(
      "Email worker API returned invalid JSON. HTTP " + status
    );
  }

  if (status < 200 || status >= 300 || result.success !== true) {
    throw new Error(
      "Email worker API failed. HTTP " + status
    );
  }

  if (!result.job) {
    return null;
  }

  const job = result.job;

  if (
    !job.id ||
    !job.leaseToken ||
    !job.submissionId ||
    !job.email ||
    !job.fullName ||
    !job.claimCode
  ) {
    // Do not include the response in this error.
    throw new Error(
      "Email worker returned an incomplete job."
    );
  }

  return job;
}


/**
 * Sends one email job.
 */
function processEmailJob(job) {
  Logger.log(
    "Processing email job " + job.id +
    " (attempt " + job.attempt + ")."
  );

  const subject = "Your Course Directory Linking Code";

  const body = `
Hello ${job.fullName},

Your registration for the 200 Level Computer Science Course Directory was successful.

Your Telegram account linking code is:

${job.claimCode}

Open the course directory through our Telegram bot and enter this code to link your Telegram account.

This code expires in 24 hours and can only be used once.

If you did not submit this registration, please contact the course directory organizers.
  `;

  // First attempt to send the email.
  try {
    MailApp.sendEmail({
      to: job.email,
      subject: subject,
      body: body
    });

  } catch (sendError) {
    Logger.log(
      "MailApp rejected email job " +
      job.id
    );

    // Report failure to Supabase.
    // Supabase will schedule the next attempt.
    try {
      completeEmailJob(
        job.id,
        job.leaseToken,
        false,
        "MailApp send failed."
      );
    } catch (completionError) {
      Logger.log(
        "Could not report email failure. The processing lease will expire."
      );
    }

    return;
  }

  // MailApp accepted the email.
  // Report success separately so that a completion API failure
  // does not incorrectly report the email as failed. The lease may
  // expire and cause a duplicate delivery, so this is at-least-once.
  try {
    completeEmailJob(
      job.id,
      job.leaseToken,
      true
    );

    Logger.log(
      "MailApp accepted email job " + job.id
    );

  } catch (completionError) {
    Logger.log(
      "Email was submitted, but job completion could not be recorded. " +
      "The processing lease will eventually expire."
    );
  }
}


/**
 * Reports email delivery outcome to Supabase.
 */
function completeEmailJob(jobId, leaseToken, success, errorMessage) {
  const payload = {
    jobId: jobId,
    leaseToken: leaseToken,
    success: success
  };

  if (errorMessage) {
    // Do not include email addresses or claim codes.
    payload.error = String(errorMessage).substring(0, 1000);
  }

  const result = postJson(
    API_URL + "/email/complete",
    payload,
    "Email completion API"
  );

  if (result.success !== true || result.completed !== true) {
    throw new Error(
      result.message || "Could not update email job."
    );
  }

  return result;
}


/**
 * Installs the independent email worker trigger.
 * Run manually once.
 */
function setupEmailWorker() {
  getWebhookSecret();
  installWorkerTrigger("processEmailQueue", 1);

  Logger.log("Email worker trigger is installed.");
}


// ============================================================
// MANUAL CLAIM-CODE RESEND
// ============================================================

function resendClaimCode(submissionId, email, fullName) {
  const normalizedSubmissionId =
    typeof submissionId === "string" ? submissionId.trim() : "";
  const normalizedEmail =
    typeof email === "string" ? email.trim() : "";
  const normalizedFullName =
    typeof fullName === "string" ? fullName.trim() : "";

  if (!normalizedSubmissionId) {
    throw new Error("A submission ID is required.");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("A valid email address is required.");
  }

  if (!normalizedFullName) {
    throw new Error("A full name is required.");
  }

  const response = UrlFetchApp.fetch(
    API_URL + "/claim-code/resend",
    {
      method: "post",
      contentType: "application/json",
      headers: getWebhookHeaders(),
      payload: JSON.stringify({
        submissionId: normalizedSubmissionId,
        email: normalizedEmail
      }),
      muteHttpExceptions: true
    }
  );
  const status = response.getResponseCode();

  let result;
  try {
    result = JSON.parse(response.getContentText());
  } catch (error) {
    throw new Error(
      "Claim-code resend API returned invalid JSON. HTTP " + status
    );
  }

  if (
    status < 200 ||
    status >= 300 ||
    !result ||
    result.success !== true
  ) {
    throw new Error(
      "Claim-code resend API rejected the request. HTTP " + status
    );
  }

  if (
    typeof result.claimCode !== "string" ||
    !result.claimCode.trim()
  ) {
    throw new Error(
      "Claim-code resend API returned no claim code."
    );
  }

  const body = `
Hello ${normalizedFullName},

Your registration for the 200 Level Computer Science Course Directory was successful.

Your Telegram account linking code is:

${result.claimCode}

Open the course directory through our Telegram bot and enter this code to link your Telegram account.

This code expires in 24 hours and can only be used once.

If you did not submit this registration, please contact the course directory organizers.
  `;

  try {
    MailApp.sendEmail({
      to: normalizedEmail,
      subject: "Your Course Directory Linking Code",
      body: body
    });
  } catch (error) {
    Logger.log("MailApp failed to submit a manual claim-code resend.");
    throw new Error(
      "The claim code was issued but the email could not be submitted."
    );
  }

  Logger.log("Manual claim-code resend email accepted.");
  return {
    success: true,
    expiresAt: typeof result.expiresAt === "string"
      ? result.expiresAt
      : null
  };
}


// ============================================================
// PHOTO QUEUE: ENQUEUE
// ============================================================

function enqueuePhotoRetry(e) {
  enqueueIndependentJob(
    e,
    PHOTO_RETRY_SHEET,
    PHOTO_RETRY_HEADERS
  );
}


// ============================================================
// REGISTRATION QUEUE: ENQUEUE
// ============================================================

function enqueueRegistrationRetry(e, error) {
  enqueueIndependentJob(
    e,
    REGISTRATION_RETRY_SHEET,
    REGISTRATION_RETRY_HEADERS,
    error
  );
}


// ============================================================
// GENERIC QUEUE UTILITIES
// ============================================================

function getQueueSheet(
  spreadsheet,
  sheetName,
  headers
) {
  let sheet = spreadsheet.getSheetByName(sheetName);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);

    sheet.getRange(
      1,
      1,
      1,
      headers.length
    ).setValues([headers]);

    sheet.setFrozenRows(1);
  }

  return sheet;
}


function enqueueIndependentJob(
  e,
  sheetName,
  headers,
  error
) {
  if (!e || !e.range) {
    throw new Error(
      "Cannot enqueue job without a valid form event."
    );
  }

  const responseSheet = e.range.getSheet();
  const spreadsheet = responseSheet.getParent();

  const submissionId = getSubmissionId(e);

  const queue = getQueueSheet(
    spreadsheet,
    sheetName,
    headers
  );

  const lock = LockService.getScriptLock();

  lock.waitLock(30000);

  try {
    const lastRow = queue.getLastRow();

    if (lastRow >= 2) {
      const rows = queue
        .getRange(
          2,
          1,
          lastRow - 1,
          headers.length
        )
        .getValues();

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];

        if (row[0] !== submissionId) continue;

        const status = row[6];

        if (
          status === "completed" ||
          status === "pending" ||
          status === "processing"
        ) {
          if (error) {
            queue.getRange(i + 2, 8).setValue(error.message);
            queue.getRange(i + 2, 10).setValue(new Date());
          }

          return;
        }

        // Requeue a previously exhausted job if a new
        // registration retry confirms the submission exists.
        if (status === "failed") {
          queue.getRange(i + 2, 5).setValue(0);
          queue.getRange(i + 2, 6).setValue(
            new Date(
              Date.now() +
              RETRY_DELAYS_MINUTES[0] * 60 * 1000
            )
          );
          queue.getRange(i + 2, 7).setValue("pending");
          queue.getRange(i + 2, 8).setValue(
            error ? error.message : ""
          );
          queue.getRange(i + 2, 10).setValue(new Date());

          return;
        }
      }
    }

    const now = new Date();

    const nextRetry = new Date(
      now.getTime() +
      RETRY_DELAYS_MINUTES[0] * 60 * 1000
    );

    queue.appendRow([
      submissionId,
      spreadsheet.getId(),
      responseSheet.getSheetId(),
      e.range.getRow(),
      0,
      nextRetry,
      "pending",
      error ? error.message : "",
      now,
      now
    ]);

    PropertiesService
      .getScriptProperties()
      .setProperty(
        "RETRY_SPREADSHEET_ID",
        spreadsheet.getId()
      );

    Logger.log(
      "Queued " + submissionId + " in " + sheetName
    );

  } finally {
    lock.releaseLock();
  }
}


// ============================================================
// QUEUE COMPLETION
// ============================================================

function markRegistrationRetryCompleted(submissionId) {
  markQueueCompleted(
    REGISTRATION_RETRY_SHEET,
    REGISTRATION_RETRY_HEADERS,
    submissionId
  );
}


function markQueueCompleted(
  sheetName,
  headers,
  submissionId
) {
  const spreadsheetId = PropertiesService
    .getScriptProperties()
    .getProperty("RETRY_SPREADSHEET_ID");

  if (!spreadsheetId) return;

  const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  const queue = spreadsheet.getSheetByName(sheetName);

  if (!queue || queue.getLastRow() < 2) return;

  const lock = LockService.getScriptLock();

  lock.waitLock(30000);

  try {
    const rows = queue
      .getRange(
        2,
        1,
        queue.getLastRow() - 1,
        headers.length
      )
      .getValues();

    rows.forEach((row, index) => {
      if (row[0] === submissionId) {
        queue.getRange(index + 2, 7).setValue("completed");
        queue.getRange(index + 2, 8).setValue("");
        queue.getRange(index + 2, 10).setValue(new Date());
      }
    });

  } finally {
    lock.releaseLock();
  }
}


// ============================================================
// QUEUE EVENT RECONSTRUCTION
// ============================================================

function getSubmissionEvent(
  spreadsheetId,
  sheetId,
  rowNumber
) {
  const spreadsheet = SpreadsheetApp.openById(spreadsheetId);

  const sheet = spreadsheet.getSheets().find(
    item => item.getSheetId() === Number(sheetId)
  );

  if (!sheet) {
    throw new Error(
      "Original response sheet could not be found."
    );
  }

  if (
    rowNumber < 2 ||
    rowNumber > sheet.getLastRow()
  ) {
    throw new Error(
      "Original response row no longer exists."
    );
  }

  const lastColumn = sheet.getLastColumn();

  const headers = sheet
    .getRange(1, 1, 1, lastColumn)
    .getDisplayValues()[0];

  const values = sheet
    .getRange(rowNumber, 1, 1, lastColumn)
    .getDisplayValues()[0];

  const namedValues = {};

  headers.forEach((header, index) => {
    if (header) {
      namedValues[header] = [values[index] || ""];
    }
  });

  return {
    namedValues: namedValues,
    range: sheet.getRange(
      rowNumber,
      1,
      1,
      lastColumn
    )
  };
}


// ============================================================
// GENERIC QUEUE PROCESSOR
// ============================================================

/**
 * Claims one eligible queue row under a script lock.
 *
 * The actual network processing happens outside the lock.
 */
function claimQueueJob(
  sheetName,
  headers
) {
  const spreadsheetId = PropertiesService
    .getScriptProperties()
    .getProperty("RETRY_SPREADSHEET_ID");

  if (!spreadsheetId) return null;

  const spreadsheet = SpreadsheetApp.openById(spreadsheetId);

  const queue = spreadsheet.getSheetByName(sheetName);

  if (!queue || queue.getLastRow() < 2) return null;

  const lock = LockService.getScriptLock();

  if (!lock.tryLock(1000)) return null;

  try {
    const now = new Date();

    const rows = queue
      .getRange(
        2,
        1,
        queue.getLastRow() - 1,
        headers.length
      )
      .getValues();

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];

      const status = row[6];
      const nextRetry = row[5];
      const updatedAt = row[9];

      const isPending =
        status === "pending" &&
        nextRetry instanceof Date &&
        nextRetry <= now;

      const isStale =
        status === "processing" &&
        updatedAt instanceof Date &&
        now.getTime() - updatedAt.getTime() >
          10 * 60 * 1000;

      if (!isPending && !isStale) continue;

      const attempts = Number(row[4]) || 0;

      if (attempts >= MAX_RETRY_ATTEMPTS) {
        queue.getRange(i + 2, 7).setValue("failed");
        queue.getRange(i + 2, 10).setValue(now);
        continue;
      }

      const job = {
        queueRow: i + 2,
        submissionId: row[0],
        spreadsheetId: row[1],
        responseSheetId: row[2],
        rowNumber: Number(row[3]),
        attempts: attempts + 1
      };

      queue.getRange(i + 2, 5).setValue(job.attempts);
      queue.getRange(i + 2, 7).setValue("processing");
      queue.getRange(i + 2, 10).setValue(now);

      return job;
    }

    return null;

  } finally {
    lock.releaseLock();
  }
}


/**
 * Updates a claimed queue job after processing.
 */
function finishQueueJob(
  sheetName,
  headers,
  job,
  error
) {
  const spreadsheet = SpreadsheetApp.openById(
    job.spreadsheetId
  );

  const queue = spreadsheet.getSheetByName(sheetName);

  if (!queue) {
    throw new Error("Queue sheet no longer exists.");
  }

  const lock = LockService.getScriptLock();

  lock.waitLock(30000);

  try {
    const now = new Date();

    if (!error) {
      queue.getRange(job.queueRow, 6).setValue("");
      queue.getRange(job.queueRow, 7).setValue("completed");
      queue.getRange(job.queueRow, 8).setValue("");
      queue.getRange(job.queueRow, 10).setValue(now);

      return;
    }

    const exhausted = job.attempts >= MAX_RETRY_ATTEMPTS;

    const nextRetry = exhausted
      ? ""
      : new Date(
          Date.now() +
          RETRY_DELAYS_MINUTES[job.attempts] * 60 * 1000
        );

    queue.getRange(job.queueRow, 6).setValue(nextRetry);
    queue.getRange(job.queueRow, 7).setValue(
      exhausted ? "failed" : "pending"
    );
    queue.getRange(job.queueRow, 8).setValue(
      String(error.message || error).substring(0, 2000)
    );
    queue.getRange(job.queueRow, 10).setValue(now);

  } finally {
    lock.releaseLock();
  }
}


// ============================================================
// REGISTRATION RETRY WORKER
// ============================================================

/**
 * Retries registration ONLY.
 *
 * After successful registration it ensures a photo job exists.
 * It never sends email or uploads photos directly.
 */
function processRegistrationRetryQueue() {
  const lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) return;
  let job = null;

  try {
    job = claimQueueJob(
      REGISTRATION_RETRY_SHEET,
      REGISTRATION_RETRY_HEADERS
    );

    if (!job) return;

    const event = getSubmissionEvent(
      job.spreadsheetId,
      job.responseSheetId,
      job.rowNumber
    );

    processRegistrationSubmission(event);

    // Registration is now confirmed. Enqueue photo work.
    enqueuePhotoRetry(event);

    finishQueueJob(
      REGISTRATION_RETRY_SHEET,
      REGISTRATION_RETRY_HEADERS,
      job,
      null
    );

    Logger.log(
      "Registration retry succeeded: " + job.submissionId
    );

  } catch (error) {
    if (job) {
      finishQueueJob(
        REGISTRATION_RETRY_SHEET,
        REGISTRATION_RETRY_HEADERS,
        job,
        error
      );

      Logger.log(
        "Registration retry failed: " +
        job.submissionId +
        " - " +
        error.message
      );
    } else {
      Logger.log("Registration retry worker failed: " + error.message);
    }
  } finally {
    lock.releaseLock();
  }
}


// ============================================================
// PHOTO RETRY WORKER
// ============================================================

/**
 * Retries photo upload and finalization ONLY.
 *
 * It never calls registration or email APIs.
 */
function processPhotoQueue() {
  const lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) return;
  let job = null;

  try {
    job = claimQueueJob(
      PHOTO_RETRY_SHEET,
      PHOTO_RETRY_HEADERS
    );

    if (!job) return;

    const event = getSubmissionEvent(
      job.spreadsheetId,
      job.responseSheetId,
      job.rowNumber
    );

    processPhotoSubmission(event);

    finishQueueJob(
      PHOTO_RETRY_SHEET,
      PHOTO_RETRY_HEADERS,
      job,
      null
    );

    Logger.log(
      "Photo retry succeeded: " + job.submissionId
    );

  } catch (error) {
    if (job) {
      finishQueueJob(
        PHOTO_RETRY_SHEET,
        PHOTO_RETRY_HEADERS,
        job,
        error
      );

      Logger.log(
        "Photo retry failed: " +
        job.submissionId +
        " - " +
        error.message
      );
    } else {
      Logger.log("Photo retry worker failed: " + error.message);
    }
  } finally {
    lock.releaseLock();
  }
}


// ============================================================
// TRIGGER INSTALLATION
// ============================================================

function installWorkerTrigger(
  functionName,
  intervalMinutes
) {
  const triggers = ScriptApp.getProjectTriggers();
  let existing = false;

  triggers.forEach(trigger => {
    if (trigger.getHandlerFunction() !== functionName) return;

    if (existing) {
      ScriptApp.deleteTrigger(trigger);
    } else {
      existing = true;
    }
  });

  if (!existing) {
    ScriptApp.newTrigger(functionName)
      .timeBased()
      .everyMinutes(intervalMinutes)
      .create();
  }
}


/**
 * Run once manually.
 *
 * Creates the registration and photo retry sheets and
 * installs their independent workers.
 */
function setupAutomaticRetries() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();

  if (!spreadsheet) {
    throw new Error("No active response spreadsheet found.");
  }

  getQueueSheet(
    spreadsheet,
    REGISTRATION_RETRY_SHEET,
    REGISTRATION_RETRY_HEADERS
  );

  getQueueSheet(
    spreadsheet,
    PHOTO_RETRY_SHEET,
    PHOTO_RETRY_HEADERS
  );

  PropertiesService
    .getScriptProperties()
    .setProperty(
      "RETRY_SPREADSHEET_ID",
      spreadsheet.getId()
    );

  installWorkerTrigger(
    "processRegistrationRetryQueue",
    1
  );

  installWorkerTrigger(
    "processPhotoQueue",
    1
  );

  Logger.log(
    "Registration and photo retry workers are installed."
  );
}


// ============================================================
// GOOGLE DRIVE PHOTO UTILITIES
// ============================================================

function extractDriveFileIds(namedValues, questionName) {
  const answers = namedValues[questionName] || [];
  const rawValue = answers.join(",");

  const matches = rawValue.matchAll(
    /(?:drive\.google\.com\/file\/d\/|[?&]id=)([A-Za-z0-9_-]{20,})/g
  );

  const ids = [...matches].map(match => match[1]);

  return [...new Set(ids)];
}


function getValidatedImage(fileId) {
  if (!fileId || typeof fileId !== "string") {
    throw new Error("Invalid Google Drive file ID.");
  }

  const file = DriveApp.getFileById(fileId);
  const blob = file.getBlob();

  const mimeType = String(blob.getContentType() || "")
    .toLowerCase()
    .trim();

  const size = blob.getBytes().length;

  if (!ALLOWED_IMAGE_TYPES.includes(mimeType)) {
    throw new Error(
      `Unsupported image type for "${file.getName()}": ${mimeType || "unknown"}`
    );
  }

  if (size <= 0) {
    throw new Error(
      `The image "${file.getName()}" is empty.`
    );
  }

  if (size > MAX_PHOTO_SIZE) {
    throw new Error(
      `The image "${file.getName()}" exceeds the 10 MB limit.`
    );
  }

  return {
    file: file,
    blob: blob,
    mimeType: mimeType,
    size: size
  };
}


// ============================================================
// REGISTRATION PHOTO UPLOAD URL REQUEST
// ============================================================

function requestPhotoUploadUrls(
  submissionId,
  profile,
  additionalPhotos
) {
  const payload = {
    submissionId: submissionId,

    profilePhoto: {
      mimeType: profile.mimeType
    },

    additionalPhotos: additionalPhotos.map(photo => ({
      mimeType: photo.mimeType
    }))
  };

  const result = postJson(
    API_URL + "/photos/upload-url",
    payload,
    "Photo upload URL API"
  );

  if (result.success !== true) {
    throw new Error(
      result.message || "Unable to generate photo upload URLs."
    );
  }

  return result;
}


// ============================================================
// SUPABASE STORAGE UPLOAD
// ============================================================

function uploadImageToSupabase(blob, signedUrl, mimeType) {
  const response = UrlFetchApp.fetch(
    signedUrl,
    {
      method: "put",
      contentType: mimeType,
      headers: {
        "x-upsert": "true"
      },
      payload: blob.getBytes(),
      muteHttpExceptions: true
    }
  );

  const status = response.getResponseCode();

  if (status < 200 || status >= 300) {
    throw new Error(
      `Supabase image upload failed. HTTP ${status}: ` +
      response.getContentText().substring(0, 1000)
    );
  }
}


// ============================================================
// COMPLETE STUDENT PHOTO UPLOAD WORKFLOW
// ============================================================

function uploadStudentPhotos(submissionId, namedValues) {
  if (!submissionId) {
    throw new Error("Missing submission ID.");
  }

  if (!namedValues) {
    throw new Error("Missing Google Form submission values.");
  }

  const profileFileIds = extractDriveFileIds(
    namedValues,
    PROFILE_PHOTO_QUESTION
  );

  const additionalFileIds = extractDriveFileIds(
    namedValues,
    ADDITIONAL_PHOTO_QUESTION
  );

  if (profileFileIds.length !== 1) {
    throw new Error(
      `Expected exactly one profile photo, received ${profileFileIds.length}.`
    );
  }

  if (additionalFileIds.length > MAX_ADDITIONAL_PHOTOS) {
    throw new Error(
      `A maximum of ${MAX_ADDITIONAL_PHOTOS} additional photos is allowed.`
    );
  }

  const profileImage = getValidatedImage(profileFileIds[0]);
  const additionalImages = [];
  for (
    let index = 0;
    index < additionalFileIds.length;
    index++
  ) {
    additionalImages.push(
      getValidatedImage(additionalFileIds[index])
    );
  }

  const uploadPlan = requestPhotoUploadUrls(
    submissionId,
    profileImage,
    additionalImages
  );

  if (uploadPlan.alreadyFinalized === true) {
    return {
      photos: [],
      alreadyFinalized: true
    };
  }

  if (
    !Array.isArray(uploadPlan.uploads) ||
    uploadPlan.uploads.length !== additionalImages.length + 1
  ) {
    throw new Error("Photo upload URL API returned an invalid upload plan.");
  }

  const images = [
    {
      photoType: "profile",
      sortOrder: 0,
      image: profileImage
    },
    ...additionalImages.map((image, index) => ({
      photoType: "additional",
      sortOrder: index + 1,
      image: image
    }))
  ];

  const uploadedPhotos = images.map((item, index) =>
    uploadImageForProcessing(
      submissionId,
      item.photoType,
      item.sortOrder,
      item.image,
      uploadPlan.uploads[index]
    )
  );

  return {
    photos: uploadedPhotos,
    alreadyFinalized: false
  };
}


// ============================================================
// REGISTRATION PHOTO FINALIZATION
// ============================================================

function finalizeStudentPhotos(submissionId, photos) {
  if (!Array.isArray(photos) || photos.length < 1) {
    throw new Error("No photo metadata was supplied for finalization.");
  }

  const result = postJson(
    API_URL + "/photos/finalise",
    {
      submissionId: submissionId,
      photos: photos,
      optimize: true
    },
    "Photo finalization API"
  );

  if (result.success !== true) {
    throw new Error(
      result.message || "Photo finalization failed."
    );
  }

  Logger.log(
    "Photo finalization successful for " + submissionId
  );

  return result;
}


// ============================================================
// REGISTRATION PHOTO UPLOAD
// ============================================================

function uploadImageForProcessing(
  submissionId,
  photoType,
  sortOrder,
  image,
  upload
) {
  if (!submissionId) {
    throw new Error("Missing submission ID.");
  }

  if (!["profile", "additional"].includes(photoType)) {
    throw new Error(`Invalid photo type: ${photoType}`);
  }

  if (
    !Number.isInteger(sortOrder) ||
    sortOrder < 0 ||
    sortOrder > MAX_ADDITIONAL_PHOTOS
  ) {
    throw new Error(`Invalid photo sort order: ${sortOrder}`);
  }

  if (photoType === "profile" && sortOrder !== 0) {
    throw new Error("Profile photo must have sort order 0.");
  }

  if (photoType === "additional" && sortOrder === 0) {
    throw new Error(
      "Additional photos must have sort orders 1–5."
    );
  }

  if (!image || !image.file || !image.blob) {
    throw new Error("Invalid image object.");
  }

  if (
    !upload ||
    upload.photoType !== photoType ||
    Number(upload.sortOrder) !== sortOrder ||
    upload.mimeType !== image.mimeType ||
    typeof upload.path !== "string" ||
    !upload.path.trim() ||
    typeof upload.signedUrl !== "string" ||
    !upload.signedUrl.trim()
  ) {
    throw new Error("Photo upload URL API returned mismatched instructions.");
  }

  uploadImageToSupabase(
    image.blob,
    upload.signedUrl,
    image.mimeType
  );

  return {
    photoType: photoType,
    sortOrder: sortOrder,
    storagePath: upload.path,
    mimeType: image.mimeType,
    fileSize: image.size
  };
}


// ============================================================
// MANUAL REGISTRATION RETRY
// ============================================================

function retrySubmissionByRow() {
  const ROW_NUMBER = 2;

  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getActiveSheet();

  if (!spreadsheet || !sheet) {
    throw new Error(
      "Unable to access the active spreadsheet."
    );
  }

  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();

  if (ROW_NUMBER < 2 || ROW_NUMBER > lastRow) {
    throw new Error(
      `Invalid row number. Choose a row between 2 and ${lastRow}.`
    );
  }

  const event = getSubmissionEvent(
    spreadsheet.getId(),
    sheet.getSheetId(),
    ROW_NUMBER
  );

  const submissionId = getSubmissionId(event);

  Logger.log(
    "Starting manual registration retry: " + submissionId
  );

  try {
    processRegistrationSubmission(event);
    enqueuePhotoRetry(event);
    markRegistrationRetryCompleted(submissionId);

    Logger.log(
      "Manual registration retry succeeded: " + submissionId
    );

  } catch (error) {
    enqueueRegistrationRetry(event, error);

    Logger.log(
      "Manual registration retry failed: " + error.message
    );

    throw error;
  }
}


// ============================================================
// MANUAL PHOTO RETRY
// ============================================================

function retryPhotoByRow() {
  const ROW_NUMBER = 2;

  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getActiveSheet();

  if (!spreadsheet || !sheet) {
    throw new Error(
      "Unable to access the active spreadsheet."
    );
  }

  const event = getSubmissionEvent(
    spreadsheet.getId(),
    sheet.getSheetId(),
    ROW_NUMBER
  );

  processPhotoSubmission(event);

  Logger.log(
    "Manual photo retry completed: " + getSubmissionId(event)
  );
}
