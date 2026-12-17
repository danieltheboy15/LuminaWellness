import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends Component<Props, State> {
  declare props: Readonly<Props>;
  declare setState: (state: Partial<State>) => void;

  public state: State = {
    hasError: false,
    message: ""
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || "An unexpected error occurred."
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Application ErrorBoundary caught error:", error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: "" });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let friendlyDetail =
        "Something interrupted the page. Please refresh and try again.";
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === "string") {
          friendlyDetail = parsed.error.includes("Missing or insufficient permissions")
            ? "You do not have permission to access or modify this clinical record."
            : parsed.error;
        }
      } catch {
        // Non-JSON error message
      }

      return (
        <div className="min-h-screen bg-[#f5f1fa] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#330e53]/15 rounded-3xl p-8 shadow-sm text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#faf7fc] border border-[#330e53]/15 flex items-center justify-center text-[#330e53]">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-extrabold text-zinc-950">
              Unable to complete request
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              {friendlyDetail}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full text-xs font-bold text-white bg-[#330e53] hover:bg-[#43146d] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reload Page</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
