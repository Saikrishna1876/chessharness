import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "@/App";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DesktopRuntimeProvider } from "@/lib/runtime";

import "./index.css";

const rootElement = document.getElementById("root");

if (!rootElement) throw new Error("Root element is missing.");

createRoot(rootElement).render(
	<StrictMode>
		<TooltipProvider>
			<DesktopRuntimeProvider>
				<App />
			</DesktopRuntimeProvider>
		</TooltipProvider>
	</StrictMode>,
);
