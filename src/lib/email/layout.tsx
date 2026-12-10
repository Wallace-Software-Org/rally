import type { ReactNode } from "react";
import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Hr,
  Html,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from "@react-email/components";
import { EMAIL_PALETTE } from "@/lib/brand";
import { getSiteUrl } from "@/lib/utils/site-url";

// Base transactional layout: 600px, inline styles, system font stack, no
// shadows, gradients, remote images, or avatars. Colors come from EMAIL_PALETTE
// (the only place email hex lives). Every template renders through this, so the
// footer pointing at the notification setting is applied once, here.

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

// Rally is light-mode only. The meta tags (in Head) declare that; this block
// restates the palette under prefers-color-scheme: dark for clients that honor
// it, so they keep the intended colors instead of auto-darkening. Some clients
// (notably Gmail iOS) force-invert regardless and ignore this, which is why the
// button also carries enough label contrast to survive inversion. Values are
// interpolated from EMAIL_PALETTE so no hex is inlined. !important overrides the
// elements' inline styles.
const COLOR_SCHEME_CSS = `
:root { color-scheme: light; supported-color-schemes: light; }
@media (prefers-color-scheme: dark) {
  .email-card { background-color: ${EMAIL_PALETTE.input} !important; border-color: ${EMAIL_PALETTE.border} !important; }
  .email-mark-teal { background-color: ${EMAIL_PALETTE.teal} !important; }
  .email-mark-ring { background-color: ${EMAIL_PALETTE.input} !important; }
  .email-text { color: ${EMAIL_PALETTE.text} !important; }
  .email-footer { color: ${EMAIL_PALETTE.muted} !important; }
  .email-link { color: ${EMAIL_PALETTE.muted} !important; }
  .email-button { background-color: ${EMAIL_PALETTE.teal} !important; color: ${EMAIL_PALETTE.buttonText} !important; }
}
`;

// Three-band brand mark for the email header: nested divs, not inline SVG
// (unreliable across mail clients) and not an image (round-trips through image
// blocking). Ratios as fractions of the outer diameter: outer 1.0, ring 0.77,
// centre 0.54 — mirrors the in-app Logo component and logo-mark.svg.
//
// Centered via padding, not absolute positioning or box-sizing: border-box.
// Each div's declared width/height is its CONTENT box; padding brings the
// rendered total up to the next size out, so the child fills the parent's
// content area exactly with no box-sizing dependency. Padding and nested
// div width/height are supported everywhere HTML email is rendered,
// including the Word-engine Outlook builds that ignore flexbox and
// position: absolute. border-radius is the one piece that isn't universal
// (Windows desktop Outlook ignores it and renders squares) — same exposure
// the single dot already had, just applied three times instead of once.
const MARK_SIZE = 20;
const MARK_RING_SIZE = MARK_SIZE * 0.77;
const MARK_CENTER_SIZE = MARK_SIZE * 0.54;
const MARK_OUTER_PAD = (MARK_SIZE - MARK_RING_SIZE) / 2;
const MARK_RING_PAD = (MARK_RING_SIZE - MARK_CENTER_SIZE) / 2;

function EmailLogoMark() {
  return (
    <div
      className="email-mark-teal"
      style={{
        boxSizing: "content-box",
        width: MARK_RING_SIZE,
        height: MARK_RING_SIZE,
        padding: MARK_OUTER_PAD,
        borderRadius: "50%",
        backgroundColor: EMAIL_PALETTE.teal,
      }}
    >
      <div
        className="email-mark-ring"
        style={{
          boxSizing: "content-box",
          width: MARK_CENTER_SIZE,
          height: MARK_CENTER_SIZE,
          padding: MARK_RING_PAD,
          borderRadius: "50%",
          backgroundColor: EMAIL_PALETTE.input,
        }}
      >
        <div
          className="email-mark-teal"
          style={{
            boxSizing: "content-box",
            width: MARK_CENTER_SIZE,
            height: MARK_CENTER_SIZE,
            borderRadius: "50%",
            backgroundColor: EMAIL_PALETTE.teal,
          }}
        />
      </div>
    </div>
  );
}

const headingStyle = {
  fontSize: "18px",
  fontWeight: 600,
  color: EMAIL_PALETTE.text,
  margin: "0 0 6px",
} as const;

const bodyStyle = {
  fontSize: "15px",
  lineHeight: "22px",
  color: EMAIL_PALETTE.text,
  margin: "0 0 16px",
} as const;

export function EmailLayout({
  preview,
  children,
  footer,
}: {
  preview: string;
  children: ReactNode;
  // Replaces the notification-settings footer. Only for internal notices that
  // are not driven by the recipient's notification toggle.
  footer?: ReactNode;
}) {
  const settingsUrl = `${getSiteUrl()}/profile/edit`;
  return (
    <Html>
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        <style dangerouslySetInnerHTML={{ __html: COLOR_SCHEME_CSS }} />
      </Head>
      <Preview>{preview}</Preview>
      <Body
        style={{
          // No background: the card sits directly on the client background
          // (white in light, dark in dark). The header, divider, and footer sit
          // on that client background too, so they stay theme-neutral.
          margin: 0,
          padding: "24px 0",
          fontFamily: FONT_STACK,
        }}
      >
        <Container style={{ maxWidth: "600px", margin: "0 auto", padding: "0 16px" }}>
          {/* Brand mark: three-band mark + wordmark. Styled table cells, not
              an image, so it survives image blocking. */}
          <Row style={{ marginBottom: "16px" }}>
            <Column style={{ width: MARK_SIZE, verticalAlign: "middle" }}>
              <EmailLogoMark />
            </Column>
            <Column style={{ verticalAlign: "middle", paddingLeft: "8px" }}>
              <Text
                className="email-text"
                style={{
                  fontSize: "16px",
                  fontWeight: 600,
                  color: EMAIL_PALETTE.text,
                  margin: 0,
                }}
              >
                Rally
              </Text>
            </Column>
          </Row>
          <Section
            className="email-card"
            style={{
              backgroundColor: EMAIL_PALETTE.input,
              border: `1px solid ${EMAIL_PALETTE.border}`,
              borderRadius: "12px",
              padding: "16px 20px",
            }}
          >
            {children}
          </Section>
          <Hr style={{ borderColor: EMAIL_PALETTE.border, margin: "24px 0 12px" }} />
          <Text
            className="email-footer"
            style={{ fontSize: "12px", lineHeight: "18px", color: EMAIL_PALETTE.muted, margin: 0 }}
          >
            {footer ?? (
              <>
                You are getting this because activity notifications are on.
                Manage them in your{" "}
                <Link
                  href={settingsUrl}
                  className="email-link"
                  style={{ color: EMAIL_PALETTE.muted, textDecoration: "underline" }}
                >
                  profile settings
                </Link>
                .
              </>
            )}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export function EmailHeading({ children }: { children: ReactNode }) {
  return (
    <Text className="email-text" style={headingStyle}>
      {children}
    </Text>
  );
}

export function EmailBody({ children }: { children: ReactNode }) {
  return (
    <Text className="email-text" style={bodyStyle}>
      {children}
    </Text>
  );
}

export function EmailButton({
  href,
  children,
}: {
  href: string;
  children: string;
}) {
  return (
    <Button
      href={href}
      className="email-button"
      style={{
        backgroundColor: EMAIL_PALETTE.teal,
        color: EMAIL_PALETTE.buttonText,
        borderRadius: "10px",
        padding: "12px 20px",
        fontSize: "14px",
        fontWeight: 600,
        textDecoration: "none",
        display: "inline-block",
      }}
    >
      {children}
    </Button>
  );
}
