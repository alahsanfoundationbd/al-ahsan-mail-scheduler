# Al-Ahsan Mail Scheduler

"Al-Ahsan Mail" নামে একটি ওয়েবসাইট তৈরি করো। UI-র ভাষা বাংলা। ডিজাইন সাদা ও নীল (#4A90E2) Light Theme, মোবাইল ও ডেস্কটপে সুন্দর।

আমি Lovable-এর সাথে আমার Gmail কানেক্ট করব। কানেক্ট করার পর ব্যাকগ্রাউন্ডে যা যা দরকার (Google OAuth, Token সংরক্ষণ ও Refresh, Gmail API দিয়ে পাঠানো, Scheduler, Queue, Database) সব তুমি নিজে তৈরি ও সেটআপ করবে। 

## সিস্টেম কীভাবে চলবে

১. আমি "Gmail সংযুক্ত করুন" বাটনে চাপব, Google-এ আমার Gmail বেছে Allow করব। সংযুক্ত Gmail ঠিকানা দেখাবে। Disconnect ও Reconnect থাকবে।

২. Website কিভাবে কাজ করবে আমি একটি সহজ ফর্মে শুধু দেব:

- কাকে পাঠাব (এক বা একাধিক ইমেইল)

- কী পাঠাব (বার্তা)

- কোন বিষয়ে (Subject)

- কখন পাঠাব (তারিখ ও সময়, Asia/Dhaka)

- কতদিন পর্যন্ত পাঠাব (একবার, প্রতিদিন, প্রতি সপ্তাহে, প্রতি মাসে, শেষ তারিখ বা মোট কতবার)

৩. সময় হওয়ার সাথে সাথে ইঞ্জিন ব্যাকগ্রাউন্ডে (প্রতি মিনিটে, ওয়েবসাইট বন্ধ থাকলেও) আমার সংযুক্ত Gmail থেকে প্রাপকের কাছে ইমেইল পাঠিয়ে দেবে। অতিরিক্ত দেরি করা যাবে না

৪. একই ইমেইল দুইবার যাবে না। ব্যর্থ হলে কারণ সংরক্ষণ করে নিজে আবার চেষ্টা করবে।

## পেজ

Dashboard (পাঠানো, ব্যর্থ, অপেক্ষমাণ, পরবর্তী ইমেইল, Gmail Status), নতুন ইমেইল পরিকল্পনা, সব পরিকল্পনার তালিকা (সম্পাদনা, বন্ধ, মুছা), Gmail সংযোগ, Activity Log।

## নিরাপত্তা

Admin Login থাকবে। Token বা Secret Frontend-এ দেখা যাবে না।

## শেষে

নিজে পরীক্ষা করে সৎভাবে বলবে কোনটা কাজ করছে। আমাকে কী করতে হবে তার ছোট বাংলা চেকলিস্ট দেবে।

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://al-ahsan-mail-scheduler.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/46386f9c-9442-4f73-9672-4c5b3b375ce7).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
