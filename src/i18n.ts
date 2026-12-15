export type Lang = 'en' | 'hi'

const hi: Record<string, string> = {
  Overview: 'अवलोकन', Shipments: 'शिपमेंट', 'Dispatch map': 'डिस्पैच मैप', Invoices: 'इनवॉइस',
  'Customer concerns': 'ग्राहक शिकायतें', 'Customer returns': 'ग्राहक रिटर्न', 'Inbound receiving': 'आवक प्राप्ति',
  'Track shipment': 'शिपमेंट ट्रैक करें', 'Business tools': 'बिज़नेस टूल', 'Team members': 'टीम सदस्य',
  Drivers: 'ड्राइवर', Vehicles: 'वाहन', 'Company profile': 'कंपनी प्रोफ़ाइल', WORKSPACE: 'कार्यक्षेत्र', MANAGE: 'प्रबंधन',
  'Sign out': 'साइन आउट', 'Sign in to your account': 'अपने खाते में साइन इन करें', 'Work email': 'ईमेल',
  Password: 'पासवर्ड', 'Continue with email': 'ईमेल से आगे बढ़ें', 'Sign in with your phone': 'फ़ोन से साइन इन करें',
  'Address book': 'पता पुस्तिका', 'Fleet costs': 'वाहन खर्च', Claims: 'दावे', Statements: 'मासिक स्टेटमेंट',
  Earnings: 'कमाई', Ratings: 'रेटिंग', Reminders: 'रिमाइंडर', 'Import / export': 'इम्पोर्ट / एक्सपोर्ट',
  'Start shift': 'शिफ़्ट शुरू करें', 'End shift': 'शिफ़्ट समाप्त करें', Save: 'सेव करें', Add: 'जोड़ें',
  Language: 'भाषा', 'Rate your delivery': 'अपनी डिलीवरी को रेट करें',
}

export function currentLang(): Lang {
  try { return localStorage.getItem('manzilflow.lang') === 'hi' ? 'hi' : 'en' } catch { return 'en' }
}

export function t(text: string): string {
  return currentLang() === 'hi' ? hi[text] ?? text : text
}

export function toggleLang(): void {
  try { localStorage.setItem('manzilflow.lang', currentLang() === 'hi' ? 'en' : 'hi') } catch { /* keep language */ }
  window.location.reload()
}
