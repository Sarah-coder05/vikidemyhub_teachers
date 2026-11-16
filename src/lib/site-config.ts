/** Contact details and legal details shown on the site. */
export const siteConfig = {
  contactEmail: "hello@vikidemyhub.com",
  hubUrl: "https://vikidemyhub.com",

  /** For the Terms and Privacy Policy. Fill in from the CAC certificate; empty parts are left out of the pages. */
  legal: {
    entityName: null as string | null, // e.g. "Vikidemy Hub Ltd"
    rcNumber: null as string | null, // CAC registration number
    address: null as string | null, // registered address, e.g. "12 Example Street, Ikeja, Lagos"
  },
};
