import type { Locale } from '../../shop/shop.constants.js';

export interface MailContent {
  subject: string;
  text: string;
}

const greeting = (locale: Locale, name: string | null): string => {
  if (locale === 'fa') return name ? `سلام ${name}،` : 'سلام،';
  return name ? `Hi ${name},` : 'Hi,';
};

/** Plain text only: nothing user-supplied is ever interpreted as markup. */
const clean = (value: string | null): string | null => (value === null ? null : value.replace(/[\r\n]+/g, ' '));

export function verifyEmailContent(locale: Locale, name: string | null, url: string): MailContent {
  const hello = greeting(locale, clean(name));
  if (locale === 'fa') {
    return {
      subject: 'تأیید ایمیل نووورا',
      text: `${hello}\n\nبرای تکمیل ساخت حساب نووورا، ایمیل خود را از این لینک تأیید کنید:\n\n${url}\n\nاین لینک تا ۲۴ ساعت معتبر است. اگر حسابی نساخته‌اید، این ایمیل را نادیده بگیرید.\n`,
    };
  }
  return {
    subject: 'Confirm your Nuvora email',
    text: `${hello}\n\nConfirm your email address to finish creating your Nuvora account:\n\n${url}\n\nThis link expires in 24 hours. If you didn't create an account, you can ignore this email.\n`,
  };
}

export function passwordResetContent(locale: Locale, name: string | null, url: string): MailContent {
  const hello = greeting(locale, clean(name));
  if (locale === 'fa') {
    return {
      subject: 'بازیابی رمز عبور نووورا',
      text: `${hello}\n\nدرخواست بازیابی رمز عبور حساب نووورای شما ثبت شد. برای انتخاب رمز جدید این لینک را باز کنید:\n\n${url}\n\nاین لینک ۳۰ دقیقه معتبر است و فقط یک بار کار می‌کند. اگر شما درخواست نکرده‌اید، این ایمیل را نادیده بگیرید؛ رمز شما تغییری نمی‌کند.\n`,
    };
  }
  return {
    subject: 'Reset your Nuvora password',
    text: `${hello}\n\nWe received a request to reset your Nuvora password. Open this link to choose a new one:\n\n${url}\n\nThis link expires in 30 minutes and works once. If you didn't request this, ignore this email; your password won't change.\n`,
  };
}

export function alreadyRegisteredContent(
  locale: Locale,
  name: string | null,
  loginUrl: string,
  resetUrl: string,
): MailContent {
  const hello = greeting(locale, clean(name));
  if (locale === 'fa') {
    return {
      subject: 'شما قبلاً در نووورا ثبت‌نام کرده‌اید',
      text: `${hello}\n\nکسی تلاش کرد با این ایمیل حساب نووورا بسازد، اما شما از قبل حساب دارید.\n\nورود: ${loginUrl}\nرمز را فراموش کرده‌اید؟ ${resetUrl}\n\nاگر این تلاش از طرف شما نبود، کاری لازم نیست.\n`,
    };
  }
  return {
    subject: 'You already have a Nuvora account',
    text: `${hello}\n\nSomeone tried to create a Nuvora account with this email address, but you already have one.\n\nSign in: ${loginUrl}\nForgot your password? ${resetUrl}\n\nIf this wasn't you, no action is needed.\n`,
  };
}

export function passwordChangedContent(locale: Locale, name: string | null, resetUrl: string): MailContent {
  const hello = greeting(locale, clean(name));
  if (locale === 'fa') {
    return {
      subject: 'رمز عبور حساب نووورا تغییر کرد',
      text: `${hello}\n\nرمز عبور حساب نووورای شما همین الان تغییر کرد و همه‌ی نشست‌های دیگر بسته شدند. اگر خودتان این کار را کرده‌اید، کاری لازم نیست.\n\nاگر شما نبودید، همین الان رمز را بازیابی کنید: ${resetUrl}\n`,
    };
  }
  return {
    subject: 'Your Nuvora password was changed',
    text: `${hello}\n\nThe password for your Nuvora account was just changed and all other sessions were signed out. If this was you, no action is needed.\n\nIf it wasn't you, reset your password right away: ${resetUrl}\n`,
  };
}

export function emailChangeConfirmContent(locale: Locale, name: string | null, url: string): MailContent {
  const hello = greeting(locale, clean(name));
  if (locale === 'fa') {
    return {
      subject: 'تأیید ایمیل جدید نووورا',
      text: `${hello}\n\nدرخواست شد این آدرس، ایمیل حساب نووورای شما شود. برای تأیید این لینک را باز کنید:\n\n${url}\n\nاین لینک ۱ ساعت معتبر است. اگر شما درخواست نکرده‌اید، این ایمیل را نادیده بگیرید؛ چیزی تغییر نمی‌کند.\n`,
    };
  }
  return {
    subject: 'Confirm your new Nuvora email',
    text: `${hello}\n\nSomeone asked to use this address as the email of a Nuvora account. Open this link to confirm:\n\n${url}\n\nThis link expires in 1 hour. If you didn't request this, ignore this email; nothing will change.\n`,
  };
}

export function emailChangedContent(locale: Locale, name: string | null, resetUrl: string): MailContent {
  const hello = greeting(locale, clean(name));
  if (locale === 'fa') {
    return {
      subject: 'ایمیل حساب نووورا تغییر کرد',
      text: `${hello}\n\nایمیل حساب نووورای شما تغییر کرد و همه‌ی دستگاه‌ها از حساب خارج شدند. دیگر برای ورود از این آدرس استفاده نمی‌شود.\n\nاگر خودتان این کار را نکرده‌اید، همین الان بازیابی حساب را شروع کنید: ${resetUrl}\n`,
    };
  }
  return {
    subject: 'Your Nuvora email was changed',
    text: `${hello}\n\nThe email address of your Nuvora account was changed and all devices were signed out. This address is no longer used to sign in.\n\nIf you didn't do this, start recovering your account right away: ${resetUrl}\n`,
  };
}

export function accountDeletedContent(locale: Locale, name: string | null): MailContent {
  const hello = greeting(locale, clean(name));
  if (locale === 'fa') {
    return {
      subject: 'حساب نووورای شما حذف شد',
      text: `${hello}\n\nحساب نووورای شما حذف و اطلاعات شخصی‌تان پاک شد. اگر خودتان این کار را نکرده‌اید، به پشتیبانی پیام بدهید.\n`,
    };
  }
  return {
    subject: 'Your Nuvora account was deleted',
    text: `${hello}\n\nYour Nuvora account was deleted and your personal data was erased. If you didn't do this, contact support.\n`,
  };
}