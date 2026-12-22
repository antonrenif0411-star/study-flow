import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: "",
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "An unexpected workspace error occurred.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("StudyFlow ErrorBoundary:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F7F8F5] p-6 text-[#252B2A] dark:bg-[#171C1B] dark:text-[#F1F4F2]">
          <div className="w-full max-w-md rounded-2xl border border-[#DCEBE2] bg-white p-6 shadow-sm dark:border-[#344B40] dark:bg-[#222A28]">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
              <AlertCircle className="h-5 w-5" />
            </div>
            <h1 className="text-lg font-semibold">Something went wrong</h1>
            <p className="mt-1 text-sm text-[#5D6B67] dark:text-[#9DB0AA]">
              A workspace sync or rendering issue interrupted this view.
            </p>
            <p className="mt-3 max-h-28 overflow-y-auto rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] p-2.5 font-mono text-xs text-[#252B2A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#126F57] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
            >
              <RotateCcw className="h-4 w-4" />
              Reload StudyFlow
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
