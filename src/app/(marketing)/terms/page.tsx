import type { Metadata } from "next";
import Link from "next/link";
import { entityLine, H2, LegalDoc, P, Table, UL } from "@/components/legal/legal-doc";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Terms of Service — Vikidemy Teachers",
  description: "The rules for teachers and learners using Vikidemy Teachers: class credits, payments, classes, cancellations and refunds.",
};

// When this wording changes, bump TERMS_VERSION in src/lib/legal.ts so teachers accept it again.
export default function TermsPage() {
  const email = siteConfig.contactEmail;
  const mail = (
    <a href={`mailto:${email}`} className="font-semibold text-brand-dark underline underline-offset-2">
      {email}
    </a>
  );
  return (
    <LegalDoc title="Terms of Service" updated="29 December 2026">
      <H2>1. About these terms</H2>
      <P>
        These Terms of Service are an agreement between you and {entityLine()}, who runs Vikidemy Teachers in Nigeria (&quot;Vikidemy&quot;,
        &quot;we&quot;, &quot;us&quot;). They cover your use of Vikidemy Teachers at teachers.vikidemyhub.com and any related apps and emails (the &quot;Service&quot;).
      </P>
      <P>
        Vikidemy Teachers lets independent tutors (&quot;teachers&quot;) take bookings and payments from their own learners and teach live classes in the
        browser. Learners are adults learning for themselves, or parents and guardians booking for a child. It is separate from the Vikidemy Hub tutoring
        service at vikidemyhub.com.
      </P>
      <P>
        You accept these terms when you tick the box at sign-up and create an account, including when you sign up with Google. If you do not agree, do
        not create an account. Our <Link href="/privacy" className="font-semibold text-brand-dark underline underline-offset-2">Privacy Policy</Link>{" "}
        explains how we handle personal data and forms part of these terms.
      </P>

      <H2>2. Who can use Vikidemy Teachers</H2>
      <UL>
        <li>Teachers must be at least 18 and able to enter a binding contract.</li>
        <li>
          Learners must be at least 18. A child under 18 can only take classes through an account created by their parent or guardian, who accepts these
          terms for them.
        </li>
        <li>The details you give us, including your name and email, must be true and kept up to date.</li>
        <li>One person per account. Do not share your login or create accounts for other people, except a parent adding their own children.</li>
      </UL>

      <H2>3. Your account</H2>
      <UL>
        <li>
          You sign up with an email and password, or with your Google account. You must confirm your email address before you can use the dashboard.
        </li>
        <li>Keep your password safe. You are responsible for everything done through your account.</li>
        <li>Tell us straight away at {mail} if you think someone else has accessed your account.</li>
        <li>
          We may send you emails about your account, classes, payments and important changes. These are part of the Service. Marketing emails are sent
          only if you opt in, and you can stop them at any time.
        </li>
      </UL>

      <H2 id="payments">4. Class credits, payments and payouts</H2>
      <P>Vikidemy Teachers is free to join and has no monthly fees. Vikidemy earns 5% of each payment a learner makes to a teacher.</P>
      <Table
        head={["Example: 8 class credits (8 classes) at ₦8,000 a class, 5% bundle discount", "Amount"]}
        rows={[
          ["Learner pays", "₦60,800"],
          ["Paystack fee (Nigerian card)", "− ₦1,012"],
          ["Vikidemy (5%)", "− ₦3,040"],
          ["Teacher receives", "₦56,748"],
        ]}
      />
      <UL>
        <li>
          <strong>Class credits.</strong> Learners buy class credits from a teacher, in bundles, at the price per class and discounts the teacher sets. 1 class credit =
          one 60-minute class with that teacher. Payments go through Paystack. We never see or store full card details.
        </li>
        <li>
          <strong>Vikidemy&apos;s fee.</strong> 5% of every payment.
        </li>
        <li>
          <strong>Paystack&apos;s fee</strong> is taken from the teacher&apos;s share. For Nigerian cards it is currently 1.5% + ₦100 (the ₦100 is waived
          under ₦2,500), capped at ₦2,000. International cards cost more. Paystack may change its fees.
        </li>
        <li>
          <strong>Payouts.</strong> Each teacher adds a Nigerian bank account in their own name. Paystack pays the teacher&apos;s share straight into it,
          usually the next working day. Paystack doesn&apos;t guarantee the timing, and may hold a first payout to a new or changed bank account
          while it checks the account. Vikidemy does not hold teachers&apos; money.
        </li>
        <li>
          <strong>Breakdowns.</strong> For every payment, the teacher can see the amount paid, the Paystack fee, Vikidemy&apos;s 5% and what they receive,
          in Earnings and by email.
        </li>
        <li>Teachers can&apos;t take bookings until their bank account is verified.</li>
        <li>
          <strong>Price changes.</strong> Teachers can change their prices at any time. Changes apply only to new purchases. We will give teachers at least
          30 days&apos; notice by email before changing Vikidemy&apos;s fee.
        </li>
        <li>
          <strong>Taxes.</strong> Teachers are responsible for tax on their own income.
        </li>
      </UL>

      <H2>5. Your students and their information</H2>
      <P>
        You bring your own students. For the information you enter about them, such as notes and session logs, you decide what to enter and why. You are
        the data controller for it, and we process it on your behalf to run the Service.
      </P>
      <P>By teaching a student on Vikidemy Teachers, you confirm that:</P>
      <UL>
        <li>you have a genuine teaching relationship with them;</li>
        <li>if the student is under 18, their parent or guardian has agreed to them having lessons with you on Vikidemy;</li>
        <li>you will only enter information you need for teaching, and keep it accurate;</li>
        <li>you will tell students and parents how their information is used, and point them to our Privacy Policy;</li>
        <li>you will pass on to us, without delay, any request from a student or parent to see, correct or delete their information.</li>
      </UL>
      <P>
        <strong>Keeping children safe.</strong> You must behave professionally with every student. Never ask a child to keep secrets, move to private
        channels without their parent knowing, or share personal images. We may suspend your account at once and report concerns to the relevant
        authorities if we believe a child may be at risk.
      </P>

      <H2>6. Live classes and messages</H2>
      <UL>
        <li>
          Classes run in the browser through a video provider we choose. Their quality depends on your and your student&apos;s internet connection and
          device.
        </li>
        <li>
          Classes are not recorded by Vikidemy. Do not record a class yourself, by any means, without the clear permission of the student and, for a child,
          their parent or guardian.
        </li>
        <li>Behave in classes as you would in a professional classroom. Our conduct rules in section 8 apply in full.</li>
        <li>
          Each student has one chat with their teacher outside class. Only the teacher and the student can send messages, photos and PDFs. The parent or
          guardian who pays can read every message in their child&apos;s chat.
        </li>
        <li>
          Messages can&apos;t be edited or deleted once sent, by anyone, including Vikidemy. Chats are kept while both accounts are open, and for 2 years
          after either account is closed, as a safety record.
        </li>
        <li>
          Vikidemy reads a chat only when someone reports it, using &quot;Tell Vikidemy&quot; or &quot;Report&quot;. Keep chats about classes and learning:
          do not ask a student or parent to pay or meet outside Vikidemy.
        </li>
        <li>
          If a class fails because of a problem on our side, contact us and we will look into it. We are not responsible for classes missed or disrupted by
          things outside our reasonable control, such as power or network outages.
        </li>
      </UL>

      <H2 id="class-rules">7. Classes, class credits, cancellations and refunds</H2>
      <P>These rules apply to every class booked through Vikidemy Teachers, and learners see them before they pay. Booking a class uses one class credit.</P>
      <Table
        head={["What happens", "Result"]}
        rows={[
          ["Learner cancels 24 hours or more before the class", "Cancelled, and the learner gets the class credit back"],
          ["Learner changes plans 1 to 24 hours before", "The class can be rescheduled, not cancelled"],
          ["Less than 1 hour before", "No changes. The class still uses the class credit"],
          ["Learner misses the class without notice", "Missed. The class credit is used"],
          ["Learner is more than 15 minutes late without notice", "The teacher may end the class. It still uses the class credit"],
          ["Learner's own internet or device problems", "The class still uses the class credit"],
          ["Teacher cancels or doesn't turn up", "The learner gets the class credit back to rebook"],
        ]}
      />
      <UL>
        <li>
          <strong>No cash refunds.</strong> All payments for class credits are final and non-refundable. Vikidemy does not refund learners, and teachers are
          not required to.
        </li>
        <li>
          <strong>Class credits never expire</strong> while the teacher&apos;s account is open.
        </li>
        <li>
          <strong>Moving class credits.</strong> A parent can move unused class credits to another child on the same account, with the same teacher. Only class credits
          not yet booked can move.
        </li>
        <li>
          If a teacher closes their account or is removed, unused class credits cannot be used with that teacher. Any arrangement for them is between the learner
          and the teacher. Vikidemy is not responsible for it, but will share the teacher&apos;s contact details with the learner on request.
        </li>
        <li>
          Disputes about a teacher&apos;s conduct or teaching are between the learner and the teacher. Vikidemy may investigate reports and suspend or
          remove teachers who break these terms.
        </li>
        <li>
          <strong>Payment errors.</strong> If you are charged twice or charged by mistake, contact us at {mail} and we will correct it through Paystack.
          Nothing in these terms removes rights you have under Nigerian consumer protection law.
        </li>
        <li>
          <strong>Refunds and chargebacks are repaid by the teacher.</strong> If a payment for a teacher&apos;s classes is refunded (for example after a
          payment error, or a refund the teacher chooses to give) or the payer&apos;s bank reverses it (a chargeback), the teacher&apos;s share of that
          payment is taken back. If Paystack has already paid that share to the teacher, the teacher must repay it to Vikidemy. We may take it from their
          future earnings, or ask them to pay it within 14 days. Vikidemy&apos;s 5% and Paystack&apos;s fee on a reversed payment are not owed to the teacher.
        </li>
        <li>Teachers can&apos;t set stricter rules than these. They may choose to be more generous, for example by offering a refund themselves.</li>
        <li>
          <strong>House rules.</strong> A teacher may add their own house rules about how their classes run, for example keeping cameras on. Learners
          agree to them when they buy class credits, and we keep a copy of the version they agreed to. House rules can&apos;t change cancellations,
          refunds, payments or anything else in these terms; if they clash, these terms apply. We may remove house rules that are unfair or unlawful.
        </li>
      </UL>

      <H2>8. Acceptable use</H2>
      <P>You must not use the Service to:</P>
      <UL>
        <li>harass, bully, threaten or discriminate against anyone, in classes or in messages;</li>
        <li>contact a child privately outside Vikidemy, or ask a student or parent to pay outside Vikidemy;</li>
        <li>share sexual, violent, hateful or otherwise harmful content;</li>
        <li>break any law, or help anyone else to;</li>
        <li>upload material you do not have the right to use, such as copied exam papers or paid course content;</li>
        <li>teach or add people as students who have not agreed to it;</li>
        <li>try to access other users&apos; accounts or data;</li>
        <li>send spam, malware, or anything that disrupts or overloads the Service;</li>
        <li>copy, resell or build a competing product from the Service.</li>
      </UL>

      <H2>9. Your content and our platform</H2>
      <UL>
        <li>
          <strong>Your content stays yours.</strong> Lesson notes, session logs, files and other material you add belong to you or your licensors.
        </li>
        <li>
          <strong>What you let us do with it.</strong> You give us permission to store, copy and display your content only as needed to run, secure and
          improve the Service for you. This permission ends when your content is deleted, except for copies kept in backups for a short time or where the
          law requires us to keep them.
        </li>
        <li>
          <strong>Reviews.</strong> After a class, a learner or parent can give the teacher a star rating and a short written review. These appear on
          the teacher&apos;s profile with the reviewer&apos;s first name, so other families know what to expect. Reviews must be honest, about the
          teaching, and follow the acceptable use rules above. Only people who had a class with the teacher can review them. Teachers can&apos;t edit or
          delete reviews, but can report one they think is unfair; we may remove reviews that are false, abusive or not about the teaching. Some
          feedback choices (such as &quot;too fast&quot;) are shown only to the teacher.
        </li>
        <li>
          <strong>Feedback.</strong> If you send us ideas or suggestions, we may use them without owing you anything.
        </li>
        <li>
          <strong>Our platform.</strong> The Vikidemy name, logo, software and design belong to us. These terms do not give you any right to use them
          beyond using the Service.
        </li>
      </UL>

      <H2>10. Suspending or closing an account</H2>
      <UL>
        <li>
          You can close your account at any time by emailing {mail}. If a learner closes their account with class credits left, those class credits are not refunded
          (see section 7).
        </li>
        <li>
          We may suspend or close your account if you seriously or repeatedly break these terms, put students at risk, or if the law requires it. Where it is
          safe and lawful, we will tell you why and give you a chance to respond.
        </li>
        <li>
          After closure we delete your account and your students&apos; information within 30 days, apart from records we must keep by law, such as payment
          records. You can ask to export your data before you close your account.
        </li>
      </UL>

      <H2>11. Disclaimers and limits of liability</H2>
      <UL>
        <li>We work hard to keep the Service running, but we provide it &quot;as is&quot; and cannot promise it will always be available or free of errors.</li>
        <li>We are not responsible for the teaching you provide, your students&apos; results, or arrangements between you and your students.</li>
        <li>
          As far as the law allows, we are not liable for indirect losses, such as lost income or lost opportunities. Our total liability to you for any
          claim is limited to the fees Vikidemy received from your payments in the 12 months before the claim.
        </li>
        <li>Nothing in these terms limits liability that cannot be limited by law.</li>
        <li>
          You agree to cover our reasonable losses and costs if a claim is brought against us because you broke these terms or the law, including in how you
          handled a student&apos;s information.
        </li>
      </UL>

      <H2>12. Changes, governing law and contact</H2>
      <UL>
        <li>
          <strong>Changes to these terms.</strong> We may update these terms as the Service grows. For important changes we will email you at least 14 days
          before they apply, and may ask you to accept them again when you next log in. The &quot;Last updated&quot; date above shows the current version.
        </li>
        <li>
          <strong>Governing law.</strong> These terms are governed by the laws of the Federal Republic of Nigeria. Disputes go to the courts of Lagos State,
          after we have first tried to settle them informally for at least 30 days.
        </li>
        <li>
          <strong>Contact.</strong> {entityLine()}, Vikidemy Teachers. Email: {mail}.
        </li>
      </UL>
    </LegalDoc>
  );
}
