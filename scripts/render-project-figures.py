"""Rebuild the local portfolio charts with matplotlib and Pillow."""

import io
from pathlib import Path

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np
from matplotlib.colors import LinearSegmentedColormap, to_rgb
from matplotlib.ticker import PercentFormatter
from PIL import Image


OUTPUT = Path(__file__).resolve().parents[1] / "assets" / "project-figures"
THEMES = {
    "light": {
        "paper": "#ffffff",
        "ink": "#181818",
        "muted": "#575757",
        "grid": "#d5d5d5",
        "accent": "#181818",
        "amber": "#8f4b1f",
        "low": "#eeeeee",
        "high": "#303030",
        "on_high": "#ffffff",
    },
    "dark": {
        "paper": "#232323",
        "ink": "#eeeeee",
        "muted": "#bcbcbc",
        "grid": "#4d4d4d",
        "accent": "#d9d9d9",
        "amber": "#f1ab71",
        "low": "#333333",
        "high": "#d9d9d9",
        "on_high": "#181818",
    },
}

# Four selected runs from the microscopy experiment log and original leaderboard plot.
MICROSCOPY_RUNS = ["v19", "v41", "v44", "v46"]
MICROSCOPY_AUC = [0.7455, 0.7563, 0.7812, 0.8236]

# Counts transcribed from the original RAF-DB test confusion matrix.
EXPRESSIONS = ["Angry", "Happy", "Neutral", "Sad"]
FURHAT_COUNTS = np.array([
    [310, 6, 9, 4],
    [15, 1151, 13, 6],
    [3, 9, 463, 3],
    [8, 11, 9, 134],
])

# Published Premier League held-out result and positive-class rate.
FOOTBALL_AP = 0.390
FOOTBALL_BASELINE = 0.065

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 19,
    "axes.unicode_minus": False,
})


def new_figure(theme, bounds):
    fig = plt.figure(figsize=(8, 4.8), dpi=120, facecolor=theme["paper"])
    ax = fig.add_axes(bounds, facecolor=theme["paper"])
    for spine in ax.spines.values():
        spine.set_visible(False)
    ax.tick_params(length=0, pad=8, colors=theme["muted"])
    ax.set_axisbelow(True)
    return fig, ax


def axis_heading(fig, x, text, theme):
    fig.text(x, 0.88, text, color=theme["ink"], fontweight="bold")


def microscopy(theme):
    fig, ax = new_figure(theme, [0.15, 0.17, 0.79, 0.64])
    axis_heading(fig, 0.15, "Public ROC AUC", theme)
    ax.set(xlim=(-0.4, 3.42), ylim=(0.73, 0.851))
    ax.set_xticks(range(len(MICROSCOPY_RUNS)), MICROSCOPY_RUNS)
    ax.set_yticks([0.74, 0.78, 0.82], ["0.74", "0.78", "0.82"])
    ax.grid(axis="y", color=theme["grid"], linewidth=0.8)
    ax.plot(MICROSCOPY_AUC, color=theme["accent"], linewidth=2.5)
    ax.scatter(range(4), MICROSCOPY_AUC, color=theme["accent"], s=77, zorder=3)
    ax.scatter(3, MICROSCOPY_AUC[-1], color=theme["amber"], s=95, zorder=4)
    # The line only rises, so the space above-left of each point is clear of it.
    for index, value in enumerate(MICROSCOPY_AUC):
        first = index == 0
        ax.annotate(
            f"{value:.4f}", (index, value), xytext=(0, 11) if first else (-9, 9),
            textcoords="offset points", ha="center" if first else "right",
            color=theme["amber"] if index == 3 else theme["ink"],
            fontsize=17, fontweight="bold",
        )
    return fig


def relative_luminance(color):
    channels = np.asarray(to_rgb(color))
    linear = np.where(channels <= 0.04045, channels / 12.92, ((channels + 0.055) / 1.055) ** 2.4)
    return linear @ [0.2126, 0.7152, 0.0722]


def furhat(theme):
    fig, ax = new_figure(theme, [0.24, 0.22, 0.69, 0.64])
    row_shares = FURHAT_COUNTS / FURHAT_COUNTS.sum(axis=1, keepdims=True)
    palette = LinearSegmentedColormap.from_list("expression", [theme["low"], theme["high"]])
    ax.imshow(row_shares, aspect="auto", interpolation="nearest", cmap=palette, vmin=0, vmax=1)
    ax.set_xticks(range(4), EXPRESSIONS, fontsize=17)
    ax.set_yticks(range(4), EXPRESSIONS, fontsize=17)
    ax.set_xticks(np.arange(0.5, 3.51), minor=True)
    ax.set_yticks(np.arange(0.5, 3.51), minor=True)
    ax.tick_params(which="minor", length=0)
    ax.grid(which="minor", color=theme["paper"], linewidth=1)
    ax.set_xlabel("Predicted expression", labelpad=11, color=theme["ink"], fontsize=18)
    ax.set_ylabel("Actual", labelpad=11, color=theme["ink"], fontsize=18)
    label_colors = {color: relative_luminance(color) for color in (theme["ink"], theme["on_high"])}
    for row, counts in enumerate(FURHAT_COUNTS):
        for column, count in enumerate(counts):
            cell_luminance = relative_luminance(palette(row_shares[row, column]))
            label_color = max(
                label_colors,
                key=lambda color: (max(cell_luminance, label_colors[color]) + 0.05)
                / (min(cell_luminance, label_colors[color]) + 0.05),
            )
            ax.text(
                column, row, f"{count:,}", ha="center", va="center",
                color=label_color, fontsize=22, fontweight="bold",
            )
    return fig


def trace_football_curve():
    # Exact threshold scores were not published. Trace the blue line in the original PNG.
    with Image.open(OUTPUT.parent / "football-precision-recall.png") as original:
        red, green, blue = np.moveaxis(np.asarray(original.convert("RGB")), 2, 0)
    line = (red < 90) & (green >= 100) & (green < 175) & (blue > 160) & (blue < 225)
    # Tick positions in the original image, from 0 to 1 on each axis.
    x_left, x_right = 266.5, 1954.5
    y_zero, y_one = 1257.5, 148.5
    height = y_zero - y_one
    positive_count = 115
    baseline_pixel = y_zero - 115 / 1758 * height
    recall_ticks = np.linspace(x_left, x_right, positive_count + 1)
    points = [(0.0, 1.0)]

    for index, (left, right) in enumerate(zip(recall_ticks, recall_ticks[1:])):
        # Sample between vertical jumps, skipping pixels from the baseline and legend.
        samples = []
        for column in range(round(left) + 4, round(right) - 3):
            rows = np.flatnonzero(line[:, column])
            rows = rows[(rows >= y_one - 3) & (rows <= y_zero)]
            if index < positive_count - 1:
                rows = rows[np.abs(rows - baseline_pixel) > 4]
            if rows.size:
                groups = np.split(rows, np.flatnonzero(np.diff(rows) != 1) + 1)
                samples.append((column, np.median(max(groups, key=len))))

        columns, rows = np.asarray(samples).T
        slope, intercept = np.polyfit(columns, rows, 1)
        precision = np.clip((y_zero - (slope * np.array([left, right]) + intercept)) / height, 0, 1)
        points.extend(zip((index / positive_count, (index + 1) / positive_count), precision))

    points.append((1.0, 115 / 1758))
    return np.asarray(points).T


def football(theme):
    fig, ax = new_figure(theme, [0.15, 0.22, 0.79, 0.59])
    axis_heading(fig, 0.15, "Precision", theme)
    fig.text(0.94, 0.88, f"AP {FOOTBALL_AP:.3f}", ha="right", color=theme["accent"], fontweight="bold")
    ax.set(xlim=(-0.01, 1.01), ylim=(0, 1.015))
    ticks = [0, 0.25, 0.5, 0.75, 1]
    tick_labels = ["0", "0.25", "0.5", "0.75", "1"]
    ax.set_xticks(ticks, tick_labels)
    ax.set_yticks(ticks, tick_labels)
    ax.grid(axis="y", color=theme["grid"], linewidth=0.8)
    ax.set_xlabel("Recall", labelpad=10, color=theme["ink"], fontsize=18)
    ax.plot(*trace_football_curve(), color=theme["accent"], linewidth=2.2, zorder=3)
    ax.axhline(FOOTBALL_BASELINE, color=theme["amber"], linestyle="dashed", linewidth=1.4)
    ax.annotate(
        f"Baseline {FOOTBALL_BASELINE:.3f}", (0.57, FOOTBALL_BASELINE),
        xytext=(0, 7), textcoords="offset points", color=theme["amber"], fontsize=17,
    )
    return fig


def stopping(theme):
    fig, ax = new_figure(theme, [0.15, 0.22, 0.79, 0.59])
    axis_heading(fig, 0.15, "Chance of choosing the best", theme)
    total = 100
    skipped = np.arange(total)
    # Under random ordering, P(r) = (r / n) * sum(1 / j, j = r, …, n-1).
    tail_sums = np.cumsum(1 / skipped[:0:-1])[::-1]
    chance = np.r_[1 / total, skipped[1:] / total * tail_sums]
    best = int(chance.argmax())
    ax.set(xlim=(0, 100), ylim=(0, 0.45))
    ax.set_xticks([0, 25, 50, 75, 100])
    ax.set_yticks(np.arange(0, 0.41, 0.1))
    ax.yaxis.set_major_formatter(PercentFormatter(1, decimals=0))
    ax.grid(axis="y", color=theme["grid"], linewidth=0.8)
    ax.set_xlabel("Candidates skipped", labelpad=10, color=theme["ink"], fontsize=18)
    ax.plot(skipped, chance, color=theme["accent"], linewidth=2.6)
    ax.vlines(best, 0, chance[best], color=theme["amber"], linewidth=1.4, linestyles="dashed")
    ax.scatter(best, chance[best], color=theme["amber"], s=99, zorder=3)
    ax.annotate(
        f"{chance[best]:.1%} at {best}", (best, chance[best]),
        xytext=(10, 15), textcoords="offset points", color=theme["amber"],
        fontweight="bold", fontsize=18,
    )
    return fig


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    charts = {
        "microscopy-leaderboard": microscopy,
        "furhat-confusion": furhat,
        "football-precision-recall": football,
        "stopping-threshold": stopping,
    }
    for mode, theme in THEMES.items():
        for name, plot in charts.items():
            fig = plot(theme)
            with io.BytesIO() as raw:
                fig.savefig(raw, format="png")
                raw.seek(0)
                with Image.open(raw) as image:
                    suffix = "-dark" if mode == "dark" else ""
                    image.convert("RGB").save(OUTPUT / f"{name}{suffix}.webp", quality=88, method=6)
            plt.close(fig)


if __name__ == "__main__":
    main()
