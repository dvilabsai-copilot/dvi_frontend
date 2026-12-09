type GuestDetails = {
  name?: unknown;
  contactNo?: unknown;
  emailId?: unknown;
  age?: unknown;
};

export const canPersistHotelHoldGuestDetails = (
  guest: GuestDetails,
): boolean => {
  const name = String(
    guest.name ?? "",
  ).trim();

  const phone = String(
    guest.contactNo ?? "",
  ).trim();

  const email = String(
    guest.emailId ?? "",
  ).trim();

  const ageText = String(
    guest.age ?? "",
  ).trim();

  const age = Number(ageText);

  const validAge =
    !ageText ||
    (
      Number.isInteger(age) &&
      age > 0 &&
      age <= 120
    );

  const validEmail =
    !email ||
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const validPhone =
    /^\+?[\d\s()-]{7,20}$/.test(phone) &&
    phone.replace(/\D/g, "").length >= 7;

  return Boolean(
    name &&
    validPhone &&
    validAge &&
    validEmail
  );
};