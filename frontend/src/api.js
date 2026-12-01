import { Capacitor } from '@capacitor/core'

export const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4001'

function getToken() {
  return localStorage.getItem('token')
}

// Computed once per page load, not per request -- a device's timezone doesn't
// change mid-session, and Intl.DateTimeFormat().resolvedOptions() is the one
// reliable way to ask "what timezone is this device actually in" (the server
// has no way to know on its own). Wrapped in try/catch since very old/locked
// -down WebViews can lack full Intl support -- a missing header just means
// the backend falls back to UTC (see geolocation.get_client_timezone), same
// as it already does for any request from a frontend build old enough to
// predate this entirely.
let _clientTimezone
try {
  _clientTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
} catch {
  _clientTimezone = ''
}

// Capacitor.getPlatform() reports 'web', 'android', or 'ios' based on which
// shell is actually running the code -- a Capacitor WebView's User-Agent
// often looks just like a mobile browser's, so the backend can't reliably
// tell these apart on its own (see geolocation.get_client_platform).
function authHeaders(tokenOverride) {
  const token = tokenOverride || getToken()
  return {
    'Content-Type': 'application/json',
    'X-Client-Platform': Capacitor.getPlatform(),
    ...(_clientTimezone ? { 'X-Client-Timezone': _clientTimezone } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  }
}

async function request(method, path, body, tokenOverride) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 25000)
  const options = {
    method,
    headers: authHeaders(tokenOverride),
    signal: controller.signal,
  }
  if (body !== undefined) {
    options.body = JSON.stringify(body)
  }
  try {
    const res = await fetch(`${BASE_URL}${path}`, options)
    clearTimeout(timeoutId)

    // 401 while a token exists = the session is gone server-side (expired from
    // inactivity, or the account was deleted) -- sessions are DB-backed now,
    // so a plain backend restart/redeploy no longer causes this.
    if (res.status === 401 && localStorage.getItem('token')) {
      window.dispatchEvent(new CustomEvent('auth:expired'))
      throw new Error('Your session has expired. Please log in again.')
    }

    const data = await res.json()
    if (!data.success) {
      const err = new Error(data.error || 'Request failed')
      if (data.code) err.code = data.code
      throw err
    }
    return data.data
  } catch (err) {
    clearTimeout(timeoutId)
    if (err.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.')
    }
    throw err
  }
}

// Only multipart upload in the app -- request() always JSON.stringify's its
// body, so this makes its own fetch call rather than extending that shared
// helper for one caller. Returns the uploaded image's absolute URL (see
// routers/admin.admin_upload_marketing_image).
async function uploadMarketingImage(file) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 25000)
  const formData = new FormData()
  formData.append('file', file)
  const token = getToken()
  try {
    const res = await fetch(`${BASE_URL}/api/admin/email-consent/upload-image`, {
      method: 'POST',
      headers: {
        'X-Client-Platform': Capacitor.getPlatform(),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        // No Content-Type here -- the browser sets the multipart boundary itself.
      },
      body: formData,
      signal: controller.signal,
    })
    clearTimeout(timeoutId)
    const data = await res.json()
    if (!data.success) throw new Error(data.error || 'Image upload failed')
    return data.data
  } catch (err) {
    clearTimeout(timeoutId)
    if (err.name === 'AbortError') throw new Error('Upload timed out. Please check your connection and try again.')
    throw err
  }
}

export const api = {
  uploadMarketingImage,

  // Auth -- guardian identity is Firebase's job now (see src/firebase.js);
  // these endpoints only resolve a login identifier to an email, exchange a
  // verified Firebase ID token for our own app session, or run the business
  // validation around registration. See routers/auth.py for the full flow.
  resolveLoginIdentifier: (identifier) =>
    request('POST', '/api/auth/resolve-login-identifier', { identifier }),
  firebaseSession: (idToken) =>
    request('POST', '/api/auth/firebase-session', { idToken }),
  registerPrecheck: (body) =>
    request('POST', '/api/auth/register/precheck', body),
  registerFinalize: (body) =>
    request('POST', '/api/auth/register/finalize', body),
  // Native (Android/iOS) Google Sign-In only -- see utils/nativeGoogleAuth.js.
  // That flow hands back a raw Google ID token, never a Firebase one, so it
  // can't go through firebaseSession/registerFinalize above; these call the
  // old pre-Firebase-migration endpoints, which were deliberately kept
  // working for exactly this (see backend/routers/auth.py's google_login/
  // google_complete).
  googleLogin: (credential) =>
    request('POST', '/api/auth/google', { credential }),
  googleComplete: (credential, dateOfBirth, gender, productUpdatesOptIn, marketingOptIn) =>
    request('POST', '/api/auth/google/complete', { credential, dateOfBirth, gender, productUpdatesOptIn, marketingOptIn }),
  activateAccount: (token) =>
    request('POST', '/api/auth/activate', { token }),
  // Split in two so a link preview / email security scanner prefetching the
  // GET can never itself unsubscribe anyone -- only the POST (from an
  // explicit button click on the confirmation page) actually does anything.
  checkUnsubscribeLink: (token, category) =>
    request('GET', `/api/email-preferences/unsubscribe?token=${encodeURIComponent(token)}&category=${encodeURIComponent(category)}`),
  unsubscribeFromEmails: (token, category) =>
    request('POST', `/api/email-preferences/unsubscribe?token=${encodeURIComponent(token)}&category=${encodeURIComponent(category)}`),
  resendActivation: (username) =>
    request('POST', '/api/auth/resend-activation', { username }),
  forgotPassword: (username, email) =>
    request('POST', '/api/auth/forgot-password', { username, email }),
  forgotUsername: (email) =>
    request('POST', '/api/auth/forgot-username', { email }),

  // Add-limits
  getLimits: () => request('GET', '/api/limits'),

  // Chores
  getChores: (status) =>
    request('GET', `/api/chores${status ? `?status=${status}` : ''}`),
  createChore: (body) => request('POST', '/api/chores', body),
  updateChore: (id, body) => request('PUT', `/api/chores/${id}`, body),
  deleteChore: (id) => request('DELETE', `/api/chores/${id}`),
  completeChore: (id) => request('POST', `/api/chores/${id}/complete`),
  approveChore: (id) => request('POST', `/api/chores/${id}/approve`),
  rejectChore: (id) => request('POST', `/api/chores/${id}/reject`),

  // Shop
  getShopItems: () => request('GET', '/api/shop'),
  createShopItem: (body) => request('POST', '/api/shop', body),
  updateShopItem: (id, body) => request('PUT', `/api/shop/${id}`, body),
  deleteShopItem: (id) => request('DELETE', `/api/shop/${id}`),
  buyShopItem: (id) => request('POST', `/api/shop/${id}/buy`),
  getShopSettings:      ()               => request('GET', '/api/shop/settings'),
  updateShopSettings:   (enabled)        => request('PUT', '/api/shop/settings', { enabled }),
  getShopPurchases:     ()               => request('GET', '/api/shop/purchases'),
  approveShopPurchase:  (id)             => request('POST', `/api/shop/purchases/${id}/approve`),
  rejectShopPurchase:   (id)             => request('POST', `/api/shop/purchases/${id}/reject`),

  // Future-Ready
  getFutureReadyModules: () => request('GET', '/api/future-ready'),
  getLearningContent: (moduleId) => request('GET', `/api/future-ready/${moduleId}/content`),
  setLearningVisibility: (moduleId, enabled, kidIds = null) => request('PUT', `/api/future-ready/${moduleId}/visibility`, { enabled, kidIds }),
  setLearningPoints: (moduleId, points) => request('PUT', `/api/future-ready/${moduleId}/points`, { points }),
  completeLearningModule: (moduleId, score, total) => request('POST', `/api/future-ready/${moduleId}/complete`, { score, total }),
  resetLearningCompletion: (moduleId, kidId) => request('DELETE', `/api/future-ready/${moduleId}/completion/${kidId}`),

  // Moral Stories
  getMoralStories: () => request('GET', '/api/moral-stories'),
  getMoralStoryContent: (moduleId) => request('GET', `/api/moral-stories/${moduleId}/content`),
  setMoralStoryVisibility: (moduleId, enabled, kidIds = null) => request('PUT', `/api/moral-stories/${moduleId}/visibility`, { enabled, kidIds }),
  setMoralStoryPoints: (moduleId, points) => request('PUT', `/api/moral-stories/${moduleId}/points`, { points }),
  completeMoralStory: (moduleId, score, total) => request('POST', `/api/moral-stories/${moduleId}/complete`, { score, total }),
  resetMoralStoryCompletion: (moduleId, kidId) => request('DELETE', `/api/moral-stories/${moduleId}/completion/${kidId}`),

  // Bedtime Stories -- same shape as Moral Stories, no quiz/score involved
  getBedtimeStories: () => request('GET', '/api/bedtime-stories'),
  getBedtimeStoryContent: (moduleId) => request('GET', `/api/bedtime-stories/${moduleId}/content`),
  setBedtimeStoryVisibility: (moduleId, enabled, kidIds = null) => request('PUT', `/api/bedtime-stories/${moduleId}/visibility`, { enabled, kidIds }),
  setBedtimeStoryPoints: (moduleId, points) => request('PUT', `/api/bedtime-stories/${moduleId}/points`, { points }),
  completeBedtimeStory: (moduleId) => request('POST', `/api/bedtime-stories/${moduleId}/complete`),
  resetBedtimeStoryCompletion: (moduleId, kidId) => request('DELETE', `/api/bedtime-stories/${moduleId}/completion/${kidId}`),

  // Quests
  getQuests: () => request('GET', '/api/quests'),
  getQuestContent: (moduleId) => request('GET', `/api/quests/${moduleId}/content`),
  setQuestVisibility: (moduleId, enabled, kidIds = null) => request('PUT', `/api/quests/${moduleId}/visibility`, { enabled, kidIds }),
  setQuestPoints: (moduleId, points) => request('PUT', `/api/quests/${moduleId}/points`, { points }),
  resetQuestCompletion: (moduleId, kidId, activityIndex) => request('DELETE', `/api/quests/${moduleId}/completion/${kidId}?activity_index=${activityIndex}`),
  submitQuestLog: (moduleId, note, activityIndex) => request('POST', `/api/quests/${moduleId}/log`, { note, activityIndex }),
  approveQuestLog: (logId) => request('POST', `/api/quests/logs/${logId}/approve`),
  rejectQuestLog: (logId) => request('POST', `/api/quests/logs/${logId}/reject`),

  // Reading Log
  searchBooks: (q) => request('GET', `/api/reading-log/search?q=${encodeURIComponent(q)}`),
  getReadingLog: () => request('GET', '/api/reading-log'),
  getReadingLogStats: (kidId) => request('GET', `/api/reading-log/stats${kidId ? `?kidId=${kidId}` : ''}`),
  getReadingLogEntries: (logId) => request('GET', `/api/reading-log/${logId}/entries`),
  assignReadingLog: (body) => request('POST', '/api/reading-log/assign', body),
  startReadingLog: (body) => request('POST', '/api/reading-log/start', body),
  addReadingLogEntry: (logId, note, currentPage) => request('POST', `/api/reading-log/${logId}/entries`, { note, currentPage: currentPage || null }),
  completeReadingLog: (logId, summary) => request('POST', `/api/reading-log/${logId}/complete`, { summary }),
  setReadingLogPoints: (logId, points) => request('PUT', `/api/reading-log/${logId}/points`, { points }),
  approveReadingLog: (logId) => request('POST', `/api/reading-log/${logId}/approve`),
  rejectReadingLog: (logId) => request('POST', `/api/reading-log/${logId}/reject`),
  removeReadingLog: (logId) => request('DELETE', `/api/reading-log/${logId}`),

  // Wallet
  getWallet: (kidId) => request('GET', `/api/wallet/${kidId}`),
  getAllWallets: () => request('GET', '/api/wallet'),
  depositToSavings: (amount) => request('POST', '/api/wallet/savings/deposit', { amount }),
  withdrawFromSavings: (amount) => request('POST', '/api/wallet/savings/withdraw', { amount }),
  setWalletGoal: (name, target) => request('PUT', '/api/wallet/goal', { name, target }),

  // Users & kids management
  getKids:           ()                    => request('GET',  '/api/users/kids'),
  addKid:            (body)               => request('POST', '/api/kids', body),
  updateKidPin:      (kidId, pin)         => request('PUT',  `/api/kids/${kidId}/pin`, { pin }),
  updateKidBirthdate: (kidId, birthMonth, birthYear) => request('PUT', `/api/kids/${kidId}/birthdate`, { birthMonth, birthYear }),
  awardBonus:        (kidId, points, reason) => request('POST', `/api/kids/${kidId}/bonus`, { points, reason }),
  adjustWallet:      (kidId, amount, reason) => request('POST', `/api/kids/${kidId}/wallet/adjust`, { amount, reason }),
  getKidReport:      (kidId, period)      => request('GET', `/api/kids/${kidId}/report?period=${period}`),

  // Account
  updateMyPin:       (pin)      => request('PUT', '/api/auth/pin', { pin }),
  deleteOwnAccount:  (tokenOverride) => request('DELETE', '/api/auth/account', undefined, tokenOverride),
  registerPushToken: (token)    => request('PUT', '/api/auth/push-token', { token }),

  // Messaging
  getContacts:  ()                       => request('GET',  '/api/messages/contacts'),
  getMessages:  (contactId)              => request('GET',  `/api/messages/${contactId}`),
  sendMessage:  (receiverId, content, quoteContent) => request('POST', '/api/messages', { receiver_id: receiverId, content, quote_content: quoteContent || null }),
  markRead:     (contactId)              => request('PUT',  `/api/messages/${contactId}/read`),

  // Support tickets
  submitContact: (body) => request('POST', '/api/contact', body),
  getMyTickets:  ()               => request('GET',  '/api/contact/tickets'),
  replyToTicket: (id, message)    => request('POST', `/api/contact/tickets/${id}/reply`, { message }),

  // Referral program
  getMyReferrals:  ()     => request('GET',  '/api/referrals/me'),
  cashOutReferrals: ()    => request('POST', '/api/referrals/cash-out'),

  // Co-guardian management
  getCoGuardian:            ()           => request('GET',    '/api/family/co-guardian'),
  addCoGuardian:            (body)       => request('POST',   '/api/family/co-guardian', body),
  updateCoGuardianPin:      (pin)        => request('PUT',    '/api/family/co-guardian/pin', { pin }),
  removeCoGuardian:         ()           => request('DELETE', '/api/family/co-guardian'),
  getCoGuardianInvite:      ()           => request('GET',    '/api/family/co-guardian/invite'),
  sendCoGuardianInvite:     (email)      => request('POST',   '/api/family/co-guardian/invite', { email }),
  cancelCoGuardianInvite:   ()           => request('DELETE', '/api/family/co-guardian/invite'),
  previewCoGuardianInvite:  (token)      => request('GET',    `/api/family/co-guardian/invite/preview?token=${encodeURIComponent(token)}`),
  acceptCoGuardianInvite:   (body)       => request('POST',   '/api/family/co-guardian/invite/accept', body),
  resendCoGuardianAccess:   (email)      => request('POST',   '/api/family/co-guardian/resend-access', { email }),
  setCoGuardianPassword:    (idToken)    => request('POST',   '/api/family/co-guardian/set-password', { idToken }),

  // Netflix-style profile picker — both calls use the "device" token
  // (the family's real login), not whichever profile is currently active.
  getFamilyProfiles: () =>
    request('GET', '/api/family/profiles', undefined, localStorage.getItem('device_token')),
  enterProfile: (profileId, pin) =>
    request('POST', `/api/family/profiles/${profileId}/enter`, { pin }, localStorage.getItem('device_token')),
  recoverPin: (idToken, newPin) =>
    request('POST', '/api/family/profiles/recover-pin', { idToken, newPin }, localStorage.getItem('device_token')),

  // Recurring chore templates
  createRecurring: (body) => request('POST',   '/api/recurring', body),
  getRecurring:    ()     => request('GET',    '/api/recurring'),
  deleteRecurring: (id)   => request('DELETE', `/api/recurring/${id}`),

  // Daily chores
  getDailyChoreTemplates:  ()                     => request('GET',    '/api/daily-chores/templates'),
  getDailyChores:          (kidId)               => request('GET',    `/api/daily-chores${kidId ? `?kidId=${kidId}` : ''}`),
  addDailyChore:           (body)                 => request('POST',   '/api/daily-chores', body),
  updateDailyChore:        (id, body)             => request('PUT',    `/api/daily-chores/${id}`, body),
  deleteDailyChore:        (id)                   => request('DELETE', `/api/daily-chores/${id}`),
  toggleDailyChore:        (id)                   => request('POST',   `/api/daily-chores/${id}/toggle`),
  approveDailyChore:       (id)                   => request('POST',   `/api/daily-chores/${id}/approve`),
  rejectDailyChore:        (id)                   => request('POST',   `/api/daily-chores/${id}/reject`),
  updateDailyChoreSettings:(kidId, deductionEnabled) => request('PUT', '/api/daily-chores/settings', { kidId, deductionEnabled }),
  regenerateDailyChores:   (kidId)                => request('POST',   `/api/daily-chores/${kidId}/regenerate`),

  // Admin
  adminFamilies:           ()              => request('GET', '/api/admin/families'),
  adminEmailConsent:       ()              => request('GET', '/api/admin/email-consent'),
  adminSendBulkEmail:      (category, subject, message, recipientIds, imageUrl, customEmails) => request('POST', '/api/admin/email-consent/send', { category, subject, message, recipientIds, imageUrl, customEmails }),
  adminResubscribeGuardian:(userId, category) => request('POST', `/api/admin/email-consent/${userId}/resubscribe?category=${category}`),
  adminListCustomRecipients: () => request('GET', '/api/admin/email-consent/custom-recipients'),
  adminResubscribeCustomEmail: (email, category) => request('POST', `/api/admin/email-consent/custom-recipients/resubscribe?email=${encodeURIComponent(email)}&category=${category}`),
  adminListCampaigns:      ()           => request('GET', '/api/admin/email-consent/campaigns'),
  adminGetCampaign:        (id)         => request('GET', `/api/admin/email-consent/campaigns/${id}`),
  adminDeleteCampaign:     (id)         => request('DELETE', `/api/admin/email-consent/campaigns/${id}`),
  adminFamilyChores:       (familyId)      => request('GET', `/api/admin/family/${familyId}/chores`),
  adminFamilyTransactions: (familyId)      => request('GET', `/api/admin/family/${familyId}/transactions`),
  adminFamilyShop:         (familyId)      => request('GET', `/api/admin/family/${familyId}/shop`),
  adminFamilyReadingLog:   (familyId)      => request('GET', `/api/admin/family/${familyId}/reading-log`),
  adminFamilyLearnGrow:    (familyId)      => request('GET', `/api/admin/family/${familyId}/learn-grow`),
  adminUpdateUser:         (userId, body)  => request('PUT', `/api/admin/user/${userId}`, body),
  adminDeleteUser:         (userId)        => request('DELETE', `/api/admin/user/${userId}`),
  adminUpdateChore:        (choreId, body) => request('PUT', `/api/admin/chore/${choreId}`, body),
  adminUpdateFamilyLimits: (familyId, body) => request('PUT', `/api/admin/family/${familyId}/limits`, body),
  adminAddKid:             (familyId, body) => request('POST', `/api/admin/family/${familyId}/kids`, body),
  adminAddCoGuardian:      (familyId, body) => request('POST', `/api/admin/family/${familyId}/co-guardian`, body),
  adminAdjustWallet:       (kidId, body)    => request('POST', `/api/admin/kid/${kidId}/wallet/adjust`, body),
  adminSuspendUser:        (userId)        => request('POST', `/api/admin/user/${userId}/suspend`),
  adminUnsuspendUser:      (userId)        => request('POST', `/api/admin/user/${userId}/unsuspend`),
  adminMessageUser:        (userId, subject, message) => request('POST', `/api/admin/user/${userId}/message`, { subject, message }),
  adminIssueTempPin:       (userId)        => request('POST', `/api/admin/user/${userId}/issue-temp-pin`),
  adminSendPasswordReset:  (userId)        => request('POST', `/api/admin/user/${userId}/send-password-reset`),
  adminTickets:            (status)        => request('GET', `/api/admin/tickets${status ? `?status=${status}` : ''}`),
  adminResolveTicket:      (id)            => request('POST', `/api/admin/tickets/${id}/resolve`),
  adminReopenTicket:       (id)            => request('POST', `/api/admin/tickets/${id}/reopen`),
  adminReplyTicket:        (id, message)   => request('POST', `/api/admin/tickets/${id}/reply`, { message }),
  adminReferralPayouts:        (status)    => request('GET', `/api/admin/referral-payouts${status ? `?status=${status}` : ''}`),
  adminFulfillReferralPayout:  (id, note)  => request('POST', `/api/admin/referral-payouts/${id}/fulfill`, { note }),
  adminRejectReferralPayout:   (id, note)  => request('POST', `/api/admin/referral-payouts/${id}/reject`, { note }),

  // Admin -- Future-Ready / Quests content management
  adminContentAgeBands:    (section)              => request('GET', `/api/admin/content/age-bands?section=${section}`),
  adminListContentTopics:  (section)              => request('GET', `/api/admin/content/topics?section=${section}`),
  adminCreateContentTopic: (body)                 => request('POST', '/api/admin/content/topics', body),
  adminUpdateContentTopic: (topicId, body)        => request('PUT', `/api/admin/content/topics/${topicId}`, body),
  adminDeleteContentTopic: (topicId)              => request('DELETE', `/api/admin/content/topics/${topicId}`),
  adminListContentModules: (topic)                => request('GET', `/api/admin/content/modules?topic=${topic}`),
  adminCreateContentModule: (body)                => request('POST', '/api/admin/content/modules', body),
  adminGetContentModule:   (moduleId)             => request('GET', `/api/admin/content/modules/${moduleId}`),
  adminUpdateContentModule: (moduleId, body)      => request('PUT', `/api/admin/content/modules/${moduleId}`, body),
  adminUpdateModuleContent: (moduleId, content)   => request('PUT', `/api/admin/content/modules/${moduleId}/content`, { content }),
  adminUpdateModuleStatus: (moduleId, status)     => request('PUT', `/api/admin/content/modules/${moduleId}/status`, { status }),
  adminDeleteContentModule: (moduleId)            => request('DELETE', `/api/admin/content/modules/${moduleId}`),

  // Admin -- content-admin account management (full admin only)
  adminListContentAdmins:   ()              => request('GET', '/api/admin/content-admins'),
  adminCreateContentAdmin:  (body)          => request('POST', '/api/admin/content-admins', body),
  adminUpdateContentAdmin:  (userId, body)  => request('PUT', `/api/admin/content-admins/${userId}`, body),
  adminSuspendContentAdmin: (userId)        => request('POST', `/api/admin/content-admins/${userId}/suspend`),
  adminUnsuspendContentAdmin: (userId)      => request('POST', `/api/admin/content-admins/${userId}/unsuspend`),
  adminDeleteContentAdmin:  (userId)        => request('DELETE', `/api/admin/content-admins/${userId}`),
  adminResendContentAdminReset: (userId)    => request('POST', `/api/admin/content-admins/${userId}/send-password-reset`),
}
