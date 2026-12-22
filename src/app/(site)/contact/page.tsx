import { EnquiryForm } from "@/components/forms/EnquiryForm";
import { contactCopy, contactEmail } from "@/content/contact";

// A Server Component. EnquiryForm is the only part that runs in the browser.
export default function ContactPage() {
  const { heading, intro, nextSteps, directContact } = contactCopy;

  return (
    <div className="mx-auto grid max-w-7xl gap-x-16 gap-y-12 px-5 py-12 md:px-8 md:py-20 lg:grid-cols-2">
      <div>
        <h1 className="text-heading-1">{heading}</h1>
        <p className="mt-6 max-w-prose text-lead">{intro}</p>

        <h2 className="mt-12 text-heading-3">{nextSteps.heading}</h2>
        <ol className="mt-4 max-w-prose list-decimal space-y-3 pl-6">
          {nextSteps.steps.map(({ lead, rest }) => (
            <li key={lead}>
              <span className="font-medium">{lead}</span> {rest}
            </li>
          ))}
        </ol>

        <p className="mt-8">
          {directContact}{" "}
          <a href={`mailto:${contactEmail}`} className="underline">
            {contactEmail}
          </a>
          .
        </p>
      </div>

      <EnquiryForm />
    </div>
  );
}
