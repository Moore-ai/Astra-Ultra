package com.astra.app;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.Test;

import static com.tngtech.archunit.core.domain.JavaClass.Predicates.resideInAPackage;
import static com.tngtech.archunit.core.domain.JavaClass.Predicates.resideOutsideOfPackage;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

class ModuleBoundaryTest {
  @Test
  void dependenciesFollowPublicContracts() {
    JavaClasses classes = new ClassFileImporter()
        .withImportOption(new ImportOption.DoNotIncludeTests()).importPackages("com.astra");
    String[] modules = {"common", "core", "workbench", "agent", "app"};
    for (int i = 0; i < modules.length; i++) {
      String current = "com.astra." + modules[i];
      noClasses().that().resideOutsideOfPackage(current + "..")
          .should().dependOnClassesThat().resideInAnyPackage(
              current + "..entity..", current + "..mapper..")
          .allowEmptyShould(true).check(classes);
      if (i > 0) {
        noClasses().that().resideOutsideOfPackage(current + "..")
            .should().dependOnClassesThat(resideInAPackage(current + "..")
                .and(resideOutsideOfPackage(current + ".api..")))
            .allowEmptyShould(true).check(classes);
      }
      for (int j = i + 1; j < modules.length; j++) {
        noClasses().that().resideInAPackage(current + "..")
            .should().dependOnClassesThat().resideInAPackage("com.astra." + modules[j] + "..")
            .allowEmptyShould(true).check(classes);
      }
    }
    noClasses().that().resideInAnyPackage("..controller..", "..web..")
        .or().haveSimpleNameEndingWith("Controller")
        .should().dependOnClassesThat().resideInAPackage("..mapper..")
        .allowEmptyShould(true).check(classes);
  }
}
