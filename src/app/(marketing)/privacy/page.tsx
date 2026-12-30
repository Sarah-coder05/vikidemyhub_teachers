import type { Metadata } from "next";
import { entityLine, H2, LegalDoc, P, Table, UL } from "@/components/legal/legal-doc";
import { siteConfig } from "@/lib/site-config";
import { CookieSettingsButton } from "@/components/analytics/analytics";

export const metadata: Metadata = {
  title: "Privacy Policy — Vikidemy Teachers",
  description: "What personal data Vikidemy Teachers collects, why, who we share it with, and your rights under the Nigeria Data Protection Act.",
};

// When this wording changes, bump PRIVACY_VERSION in src/lib/legal.ts so teachers accept it again.
export default function PrivacyPage() {
  const email = siteConfig.contactEmail;
  const mail = (
    <a href={`mailto:${email}`} className="font-semibold text-brand-dark underline underline-offset-2">
      {email}
    </a>
  );
  const link = (href: string, text: string) => (
    <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-brand-dark underline underline-offset-2">
      {text}
    </a>
  );
  return (
    <LegalDoc
      title="Privacy Policy"
      updated="30 December 2026"
      intro={
        <>
          <strong>The short version.</strong> We collect what we need to run Vikidemy Teachers: profiles, learners&apos; details, classes, payments and
          teachers&apos; payouts. We use it to provide the Service, never sell it, and share it only with the providers that help us run it. Some of it is
          stored outside Nigeria, which you agree to at sign-up. You can see, correct, export or delete your data at any time by emailing {mail}.
        </>
      }
    >
      <H2>1. Who we are and the law we follow</H2>
      <P>
        Vikidemy Teachers at teachers.vikidemyhub.com is run by {entityLine()}, in Nigeria. We follow the Nigeria Data Protection Act 2023 (NDPA) and the NDPA
        General Application and Implementation Directive (GAID), in force since 19 September 2025.
      </P>
      <P>Our two roles:</P>
      <UL>
        <li>
          For accounts, payments and payouts, we are the data controller. This covers teachers, and learners or parents who create an account from a
          teacher&apos;s link.
        </li>
        <li>
          For notes and session logs a teacher writes about a learner, the teacher and Vikidemy are both responsible: the teacher for what they write and
          share, and Vikidemy for storing and protecting it.
        </li>
        <li>
          Teachers see their own learners&apos; names, grades, bookings and messages, and the name, email address and phone number (if given) of the
          parent or adult learner who pays, so they can get in touch about classes. They never see learners&apos; card details.
        </li>
        <li>
          If you rate a class, your star rating and any written review are public on the teacher&apos;s profile with your first name only (for example
          &quot;Funmi · Parent&quot;). The extra feedback choices, such as &quot;too fast&quot;, are seen only by the teacher.
        </li>
      </UL>
      <P>Data protection contact: the Vikidemy data protection team, {mail}.</P>

      <H2>2. What we collect</H2>
      <Table
        head={["Whose data", "What", "Where it comes from"]}
        rows={[
          [
            "Teachers",
            "Name, email, password (stored encrypted), profile photo, optional phone or WhatsApp number, subjects, grades taught, curricula, time zone, profile details (including house rules), intro video and certificates",
            "You, at sign-up and in your profile",
          ],
          [
            "Teachers' payouts",
            "Bank name, account number and the account name your bank confirms, price and bundles, payouts received",
            "You, and Paystack when it verifies your account",
          ],
          [
            "Learners and parents",
            "Account holder's name, email and password; for a child, the child's first name and grade, and, if the parent sets one up, the child's username and password",
            "You, when you sign up from a teacher's link",
          ],
          ["People who use Google", "Name, email and profile photo from your Google account", "Google, when you choose “Continue with Google”"],
          [
            "Classes",
            "Availability, bookings, class times, attendance, session logs (topic, performance, engagement, homework, notes) and reviews",
            "Teachers and learners using the Service",
          ],
          ["Live classes", "Audio and video, carried live between participants only. Classes are not recorded.", "Participants' devices"],
          [
            "Messages",
            "Messages, photos and PDFs sent in the chat between a teacher and a student, when they were read, and reports about a chat",
            "Teachers and students using the chat",
          ],
          [
            "Payments",
            "Class credits bought, amounts, dates, the last four digits and type of card, and a copy of the teacher's house rules you agreed to when paying",
            "Paystack. We never receive full card numbers.",
          ],
          ["Technical", "IP address, browser and device type, log-in times, error logs", "Your device, automatically"],
        ]}
      />
      <P>
        We do not ask for sensitive personal data such as health, religion or political views. Please do not enter it in notes or session logs.
      </P>

      <H2>3. Why we use it, and our lawful basis</H2>
      <Table
        head={["Purpose", "Lawful basis under the NDPA"]}
        rows={[
          ["Create and run your account, scheduling and live classes", "Performing our contract with you"],
          ["Send account, booking and payment emails and class reminders", "Performing our contract with you"],
          ["Let teachers and students message each other, and let a paying parent read their child's chat", "Performing our contract with you"],
          [
            "Keep chats as a safety record, and read a chat only when someone reports it",
            "Our legitimate interest, and the parent's, in keeping children safe",
          ],
          [
            "Take learners' payments, split them with teachers, pay teachers and keep payment records",
            "Contract, and our legal obligations (tax and accounting)",
          ],
          ["Store data on servers outside Nigeria", "Your explicit consent, given at sign-up (section 6)"],
          ["Keep the Service secure, prevent fraud and fix errors", "Our legitimate interests"],
          ["Improve the Service using usage patterns", "Our legitimate interests"],
          ["Send tips and product news", "Your explicit consent (opt-in only, withdraw at any time)"],
        ]}
      />
      <P>
        We do not sell personal data. We do not use it for advertising, and we make no automated decisions that have legal or similar effects on you.
      </P>

      <H2>4. Children&apos;s information</H2>
      <P>Many students are under 18. Under the NDPA and GAID, a child&apos;s data needs the explicit consent of a parent or guardian.</P>
      <UL>
        <li>
          A child can only take classes through an account created by their parent or guardian, who gives consent for the child&apos;s information when
          signing up.
        </li>
        <li>We ask only for the child&apos;s first name and grade. Parents can add more children later.</li>
        <li>
          A parent can set up a sign-in for their child with a username and password (no email needed). A child signed in this way sees only their own
          classes and chat, never payments, and can&apos;t book, move or cancel classes.
        </li>
        <li>
          The parent who pays can read every message in their child&apos;s chat with a teacher, including photos and files. Nobody can edit or delete a
          message. Vikidemy reads a chat only when someone reports it.
        </li>
        <li>We never show children advertising and never send marketing to children.</li>
        <li>A parent or guardian can see, correct or delete their child&apos;s information from their account, or by emailing {mail}.</li>
      </UL>

      <H2>5. Who we share it with</H2>
      <P>
        We share personal data only with the service providers below, under contracts that limit their use of it to providing their service to us. We also
        share it if the law or a court requires it, or to protect someone&apos;s safety.
      </P>
      <Table
        head={["Provider", "What they do for us", "Data involved"]}
        rows={[
          ["Supabase", "Database, log-in and file storage", "All account, learner, class and payment records"],
          ["Google Cloud", "Website hosting (in Belgium)", "Technical data, and everything passing through the website"],
          ["Google (Gmail) and Resend", "Sending emails", "Names and email addresses, email content"],
          ["Paystack", "Learner payments, splitting them and paying teachers into their bank accounts", "Payment details, teachers' bank details"],
          ["Cloudinary", "Storing and showing profile photos and intro videos", "Teachers' photos, videos and certificates"],
          ["Google", "“Continue with Google” sign-in, when you choose it", "Name, email, profile photo"],
          ["Cloudflare", "Live in-browser classes", "Live audio and video, display names"],
          [
            "Google Analytics and Google Ads",
            "Counting visits to our public pages and which links or ads bring teachers to sign up, only if you press Accept on the cookie banner",
            "Pages visited, the link or ad you came from, device, browser, approximate location and a cookie ID. Never names, emails or phone numbers.",
          ],
        ]}
      />
      <P>All teachers&apos; data stays private to their own account. Other teachers cannot see your students.</P>

      <H2>6. Data stored outside Nigeria</H2>
      <P>
        Our providers store and process data on servers outside Nigeria, for example in the United Kingdom (our database), the European Union and the United
        States. Under GAID, sending data to a country without an NDPC adequacy decision requires the person&apos;s explicit consent.
      </P>
      <UL>
        <li>Teachers give this consent by ticking the box at sign-up.</li>
        <li>Learners and parents give the same consent by ticking the box when they sign up.</li>
        <li>Google Analytics data is processed in the United States, only if you press Accept on the cookie banner.</li>
        <li>We choose providers with strong security, encryption in transit and at rest, and contracts that protect the data.</li>
      </UL>

      <H2>7. How long we keep it</H2>
      <Table
        head={["Data", "How long"]}
        rows={[
          ["Teacher account and profile", "While your account is open, then deleted within 30 days of closing it"],
          ["Students and session logs", "Until the teacher deletes them or closes their account, then within 30 days"],
          ["Live class audio and video", "Not stored. It exists only while the class is live."],
          [
            "Chat messages, photos and PDFs",
            "Kept while both the teacher's and the student's accounts are open; they can't be edited or deleted. If either account is closed, kept for 2 years as a safety record, then deleted.",
          ],
          ["Reports about a chat", "Kept as long as the chat they are about"],
          ["Payment and payout records", "6 years, as Nigerian tax law requires"],
          ["Technical and security logs", "90 days"],
          ["Google Analytics data (only if you accepted cookies)", "14 months, then deleted by Google"],
          ["Backups", "Overwritten within 30 days"],
        ]}
      />

      <H2>8. Keeping it secure</H2>
      <UL>
        <li>Data is encrypted in transit (HTTPS) and at rest.</li>
        <li>Database security rules mean each teacher can reach only their own records. Learners see only their own classes and notes.</li>
        <li>Passwords are stored hashed, never in plain text, and only a few staff can access production systems.</li>
        <li>
          If a breach is likely to put you at risk, we will tell the NDPC within 72 hours and tell affected people without undue delay, as the NDPA requires.
        </li>
      </UL>

      <H2>9. Your rights and how to complain</H2>
      <P>Under the NDPA you have the right to:</P>
      <UL>
        <li>know what data we hold about you and get a copy;</li>
        <li>have wrong or incomplete data corrected;</li>
        <li>have your data deleted;</li>
        <li>receive your data in a common format and move it elsewhere;</li>
        <li>object to or limit how we use it;</li>
        <li>withdraw consent at any time, without affecting what was done before.</li>
      </UL>
      <P>
        Email {mail} to use any of these rights. We will reply within 30 days. If your request is about notes a teacher wrote about you or your child, we
        will involve that teacher in the response.
      </P>
      <P>
        If you are unhappy with how we handled your data, you can send us a formal complaint, known as a Standard Notice to Address Grievance (SNAG) under
        GAID. You can also complain to the {link("https://ndpc.gov.ng", "Nigeria Data Protection Commission")} at any time.
      </P>

      <H2 id="cookies">10. Cookies, marketing, changes and contact</H2>
      <UL>
        <li>
          <strong>Cookies we always use.</strong> Cookies that keep you logged in and the Service secure, and one that remembers your cookie choice.
        </li>
        <li>
          <strong>Google Analytics (optional).</strong> On our public pages (the home page, teachers&apos; pages, sign-up, log-in, Terms and Privacy) we
          use Google Analytics to see how people find and use the site, and to measure which links and Google ads bring teachers to sign up. It runs only
          if you press Accept on the cookie banner. If you press Decline, it never loads and sets no cookies. It is never used in the learner area, the
          classroom, or teachers&apos; and admins&apos; logged-in pages, except to count a confirmed payment (its amount only) for someone who accepted. We
          never send Google names, email addresses or phone numbers, and we don&apos;t use it for ad personalisation. You can change your choice at any
          time: <CookieSettingsButton className="text-brand-dark" />.
        </li>
        <li>
          <strong>Marketing emails.</strong> We send tips and product news only if you tick the optional box at sign-up or opt in later. Every such email has
          an unsubscribe link.
        </li>
        <li>
          <strong>Changes to this policy.</strong> If we make important changes, we will email you before they apply. The &quot;Last updated&quot; date above
          shows the current version.
        </li>
        <li>
          <strong>Contact.</strong> {entityLine()}, Vikidemy Teachers. Privacy questions: {mail}.
        </li>
      </UL>
    </LegalDoc>
  );
}
