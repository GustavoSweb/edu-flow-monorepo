import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function make(paths: ReactNode, displayName: string) {
  function Icon({ size = 20, ...props }: IconProps) {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...props}
      >
        {paths}
      </svg>
    );
  }
  Icon.displayName = displayName;
  return Icon;
}

/** Ícones de traço usados nas telas (mesmo desenho do protótipo). */
export const IconBell = make(<path d="M18 8a6 6 0 0 0-12 0v5l-2 3h16l-2-3zM10 20a2 2 0 0 0 4 0" />, "IconBell");
export const IconPlay = make(<path d="M7 4.5v15l12-7.5z" />, "IconPlay");
export const IconPdf = make(
  <>
    <path d="M6 3h9l4 4v14H6z" />
    <path d="M9 11h7M9 14.5h7M9 18h4" />
  </>,
  "IconPdf",
);
export const IconQuestion = make(
  <>
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
    <path d="M9.8 9.7a2.3 2.3 0 1 1 3.2 2.1c-.6.3-1 .8-1 1.5v.4M12 16.8v.2" />
  </>,
  "IconQuestion",
);
export const IconCheck = make(<path d="m4 12.5 5 5L20 6.5" />, "IconCheck");
export const IconX = make(<path d="M6 6l12 12M18 6 6 18" />, "IconX");
export const IconPlus = make(<path d="M12 5v14M5 12h14" />, "IconPlus");
export const IconUpload = make(<path d="M12 16V4M7 9l5-5 5 5M5 20h14" />, "IconUpload");
export const IconLink = make(
  <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  "IconLink",
);
export const IconPencil = make(<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />, "IconPencil");
export const IconLock = make(
  <>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
  </>,
  "IconLock",
);
export const IconShield = make(<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z" />, "IconShield");
export const IconClock = make(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </>,
  "IconClock",
);
export const IconUsers = make(
  <>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M3 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M15.5 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14.8c2 .7 3.2 2.5 3.5 5.2" />
  </>,
  "IconUsers",
);
export const IconBook = make(<path d="M4 5h6.5A1.5 1.5 0 0 1 12 6.5V20a1.5 1.5 0 0 0-1.5-1.5H4zM20 5h-6.5A1.5 1.5 0 0 0 12 6.5V20a1.5 1.5 0 0 1 1.5-1.5H20z" />, "IconBook");
export const IconChart = make(<path d="M5 20h14M8 16v-5M12 16V7M16 16v-8" />, "IconChart");
export const IconCart = make(
  <>
    <path d="M3.5 4.5h2l2 10h10l2-7H7" />
    <circle cx="9" cy="19" r=".8" />
    <circle cx="17" cy="19" r=".8" />
  </>,
  "IconCart",
);
export const IconGrip = make(
  <>
    <circle cx="9" cy="6" r=".6" />
    <circle cx="9" cy="12" r=".6" />
    <circle cx="9" cy="18" r=".6" />
    <circle cx="15" cy="6" r=".6" />
    <circle cx="15" cy="12" r=".6" />
    <circle cx="15" cy="18" r=".6" />
  </>,
  "IconGrip",
);
export const IconSearch = make(
  <>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </>,
  "IconSearch",
);
export const IconArrowLeft = make(<path d="M19 12H5M11 6l-6 6 6 6" />, "IconArrowLeft");
export const IconArrowRight = make(<path d="M5 12h14M13 6l6 6-6 6" />, "IconArrowRight");
export const IconCertificate = make(
  <>
    <path d="M6 3h9l4 4v6M6 3v18h7" />
    <path d="M9 9h6M9 12.5h4" />
    <circle cx="17.5" cy="17" r="3" />
    <path d="m19.5 19.3 1.5 1.7" />
  </>,
  "IconCertificate",
);
