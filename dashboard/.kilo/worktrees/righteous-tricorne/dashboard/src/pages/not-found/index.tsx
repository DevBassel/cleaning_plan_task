import { Home } from "lucide-react";
import { Link } from "react-router";

import { EmptyState } from "@/components/shared/empty-state";
import { PageContainer } from "@/components/shared/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <PageContainer>
      <PageHeader
        title="Page not found"
        description="The page you are looking for does not exist or has moved."
      />
      <EmptyState
        icon={Home}
        title="404"
        description="Check the address or return to the overview page."
        action={
          <Button asChild>
            <Link to="/">Back to Overview</Link>
          </Button>
        }
      />
    </PageContainer>
  );
}

NotFoundPage.displayName = "NotFoundPage";
