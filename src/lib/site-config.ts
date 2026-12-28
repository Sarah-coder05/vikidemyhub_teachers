/** Contact details and legal details shown on the site. */
export const siteConfig = {
  contactEmail: "vikidemyteacher@gmail.com",
  hubUrl: "https://vikidemyhub.com",

  /** For the Terms and Privacy Policy. Fill in from the CAC certificate; empty parts are left out of the pages. */
  legal: {
    entityName: "Sarah Moses" as string | null, // who runs Vikidemy Teachers (a person or a registered business)
    rcNumber: null as string | null, // CAC registration number
    address: null as string | null, // registered address, e.g. "12 Example Street, Ikeja, Lagos"
  },
};
