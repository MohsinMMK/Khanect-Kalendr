import type { ReactNode } from "react";

/** What a person does, for a ProfileCard's `details`: a small heading and a list of tags. */
export function ProfileCardTags({ heading, tags, children }: { heading: string; tags: string[]; children?: ReactNode }) {
  return (
    <>
      <p className="profile-card__details-heading">{heading}</p>
      {tags.length > 0 ? (
        <ul className="profile-card__tags">
          {tags.map((tag) => (
            <li key={tag} className="profile-card__tag">{tag}</li>
          ))}
        </ul>
      ) : null}
      {children}
    </>
  );
}
