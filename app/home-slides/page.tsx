import { listHomeSlides } from "@/lib/repositories";
import { HOME_SLIDE_KEY_PREFIX, MAX_HOME_SLIDES } from "@/lib/schemas";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Message,
  PageHeader,
  SectionHeading,
} from "@/app/_ui";
import { moveHomeSlideAction } from "./actions";
import { AddSlideForm } from "./AddSlideForm";
import { DeleteSlideButton } from "./DeleteSlideButton";
import { EditSlideForm } from "./EditSlideForm";

// No dynamic route segment, so Next would otherwise prerender this page at
// build time.
export const dynamic = "force-dynamic";

export default async function HomeSlidesPage() {
  const slides = await listHomeSlides();
  const noneVisible = slides.length > 0 && !slides.some((slide) => slide.visible);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Home slides">
        The photo carousel at the top of the website&apos;s home page. Changes
        appear on the website after the next publish.
      </PageHeader>

      <section className="flex flex-col gap-4" aria-labelledby="add-heading">
        <SectionHeading>
          <span id="add-heading">Add a slide</span>
        </SectionHeading>
        {slides.length >= MAX_HOME_SLIDES ? (
          <Message tone="info">
            The carousel has the maximum of {MAX_HOME_SLIDES} slides, including
            hidden ones. Delete one to add another.
          </Message>
        ) : (
          <Card>
            <AddSlideForm />
          </Card>
        )}
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="slides-heading">
        <SectionHeading
          count={`${slides.length} of ${MAX_HOME_SLIDES}`}
          countTestId="slide-count"
        >
          <span id="slides-heading">Slides</span>
        </SectionHeading>

        {noneVisible && (
          <Message tone="warning">
            Every slide is hidden, so the website shows the squad photo instead.
          </Message>
        )}

        {slides.length === 0 ? (
          <EmptyState>
            No slides yet. The website shows the squad photo until some are
            added.
          </EmptyState>
        ) : (
          <ol className="m-0 grid list-none gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">
            {slides.map((slide, index) => {
              const position = index + 1;
              return (
                <li key={slide.key} data-testid="home-slide">
                  <Card className="flex h-full flex-col gap-4">
                    {/* eslint-disable-next-line @next/next/no-img-element -- served by our own read-through route; it's already processed WebP */}
                    <img
                      src={`/home-slides/photos/${slide.key.slice(HOME_SLIDE_KEY_PREFIX.length)}`}
                      alt={slide.caption}
                      className="aspect-video w-full bg-sunken object-contain"
                      loading="lazy"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <span className="t-label text-fg-secondary">
                          Slide {position}
                        </span>
                        {!slide.visible && <Badge>Hidden</Badge>}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {index > 0 && (
                          <form
                            action={moveHomeSlideAction.bind(
                              null,
                              slide.key,
                              "earlier",
                            )}
                          >
                            <Button type="submit" variant="secondary" size="sm">
                              <span aria-hidden="true">←</span> Earlier
                              <span className="sr-only">
                                {" "}
                                (move slide {position})
                              </span>
                            </Button>
                          </form>
                        )}
                        {index < slides.length - 1 && (
                          <form
                            action={moveHomeSlideAction.bind(
                              null,
                              slide.key,
                              "later",
                            )}
                          >
                            <Button type="submit" variant="secondary" size="sm">
                              Later <span aria-hidden="true">→</span>
                              <span className="sr-only">
                                {" "}
                                (move slide {position})
                              </span>
                            </Button>
                          </form>
                        )}
                        <DeleteSlideButton
                          slideKey={slide.key}
                          position={position}
                        />
                      </div>
                    </div>
                    <EditSlideForm slide={slide} position={position} />
                  </Card>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
