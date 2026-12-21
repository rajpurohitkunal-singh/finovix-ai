function goals() {
  const promptForGoal =
    db.goal.length === 0 &&
    getOnboardingAnswers()?.q1?.includes("save_goal");
  return (
    (promptForGoal
      ? card(
          t("onboarding.goalPromptTitle"),
          "<p>" + t("onboarding.goalPromptCopy") + "</p>",
          btn(t("onboarding.addFirstGoal"), "goal", "primary"),
        )
      : "") +
    '<section class="pair">' +
    db.goal
      .map((x, i) => {
        let months = Math.ceil((x.amount - x.saved) / x.pace);
        return card(
          '<span class="user-content">' + esc(x.title) + "</span>",
          "<strong>" +
            money(x.saved) +
            "</strong> of " +
            money(x.amount) +
            progress(x.saved, x.amount) +
            "<p>" +
            Math.floor((x.saved / x.amount) * 100) +
            "% · " +
            (months
              ? "Estimated completion " +
                (months < 1200 ? month(months) : "in " + months + " months") +
                " at " +
                money(x.pace) +
                "/month"
              : "Completed") +
            "</p><br>" +
            (months ? btn("+ Contribute", "add:" + i, "primary") : ""),
          btn("Edit", "goal:" + i, "link"),
        );
      })
      .join("") +
    "</section><p>Savings are earmarked within your balance. Contributions do not create expenses. Monthly amounts are planning assumptions.</p>"
  );
}
